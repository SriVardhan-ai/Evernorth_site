import { useCallback, useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";

let uid = 0;
const nextId = () => `m${++uid}`;
const AGENT_STATE = "lk.agent.state";

/**
 * One LiveKit connection that serves both voice and text chat.
 *  - voice: microphone on, the assistant's audio is audible
 *  - chat:  microphone off, the assistant's audio is muted in this browser
 * Messages are typed to the agent on the "lk.chat" topic; everything the agent says
 * (and your own speech) arrives as text on "lk.transcription".
 */
export function useAssistant(getToken) {
  const roomRef = useRef(null);
  const audioEls = useRef([]);
  const segMap = useRef(new Map());
  const pendingRef = useRef(null);
  const voiceRef = useRef(false);
  const readyRef = useRef(false);
  const timerRef = useRef(null);

  const [status, setStatus] = useState("idle"); // idle | connecting | connected
  const [messages, setMessages] = useState([]);
  const [voiceOn, setVoiceOn] = useState(false);
  const [agentReady, setAgentReady] = useState(false);
  const [agentState, setAgentState] = useState("idle");
  const [awaiting, setAwaiting] = useState(false);
  const [level, setLevel] = useState(0);
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [error, setError] = useState("");

  const deliver = useCallback(async (text) => {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.localParticipant.sendText(text, { topic: "lk.chat" });
    } catch (e) {
      setAwaiting(false);
      setError("Couldn't send your message: " + (e?.message || e));
    }
  }, []);

  const markReady = useCallback(() => {
    if (readyRef.current) return;
    readyRef.current = true;
    setAgentReady(true);
    if (pendingRef.current) {
      const q = pendingRef.current;
      pendingRef.current = null;
      setTimeout(() => deliver(q), 300);
    }
  }, [deliver]);

  const upsert = useCallback((seg, who, text) => {
    const known = segMap.current.get(seg);
    if (!known) {
      const id = nextId();
      segMap.current.set(seg, id);
      setMessages((m) => [...m, { id, who, text }]);
    } else {
      setMessages((m) => m.map((x) => (x.id === known ? { ...x, text } : x)));
    }
  }, []);

  const onAgentState = useCallback(
    (st) => {
      setAgentState(st);
      if (st !== "initializing") markReady();
      if (st === "speaking" || st === "thinking") setAwaiting(false);
    },
    [markReady]
  );

  const cleanup = useCallback(() => {
    clearInterval(timerRef.current);
    audioEls.current.forEach((el) => el.remove());
    audioEls.current = [];
    roomRef.current = null;
    readyRef.current = false;
    pendingRef.current = null;
    voiceRef.current = false;
    segMap.current.clear();
    setStatus("idle");
    setVoiceOn(false);
    setAgentReady(false);
    setAgentState("idle");
    setAwaiting(false);
    setLevel(0);
    setUserSpeaking(false);
    setMessages([]);
  }, []);

  const connect = useCallback(
    async (withVoice) => {
      if (roomRef.current) return;
      if (import.meta.env.VITE_PREVIEW) {
        setError("This is a static preview, so the assistant is not connected. Run the project locally to talk to it.");
        return;
      }
      setError("");
      setStatus("connecting");
      setMessages([]);
      const room = new Room();
      roomRef.current = room;
      voiceRef.current = withVoice;
      setVoiceOn(withVoice);

      try {
        // Signed-in members send their access token so the server can sign their identity into the call.
        const access = getToken ? await getToken() : null;
        const res = await fetch("/api/token", { headers: access ? { Authorization: `Bearer ${access}` } : {} });
        if (res.status === 401) throw new Error("your session has expired. Please sign in again");
        if (!res.ok) throw new Error(`the token server answered ${res.status}`);
        const { url, token } = await res.json();

        room.on(RoomEvent.TrackSubscribed, (track) => {
          if (track.kind !== Track.Kind.Audio) return;
          const el = track.attach();
          el.autoplay = true;
          el.muted = !voiceRef.current;
          document.body.appendChild(el);
          audioEls.current.push(el);
        });
        room.on(RoomEvent.ParticipantAttributesChanged, (changed, participant) => {
          if (participant.identity === room.localParticipant.identity) return;
          if (changed?.[AGENT_STATE]) onAgentState(changed[AGENT_STATE]);
        });
        room.on(RoomEvent.Disconnected, () => {
          if (roomRef.current === room) cleanup();
        });
        if (typeof room.registerTextStreamHandler === "function") {
          room.registerTextStreamHandler("lk.transcription", async (reader, info) => {
            const seg = reader.info.attributes?.["lk.segment_id"] || reader.info.id;
            const isAgent = info.identity !== room.localParticipant.identity;
            if (isAgent) {
              markReady();
              setAwaiting(false);
            }
            let text = "";
            for await (const chunk of reader) {
              text += chunk;
              upsert(seg, isAgent ? "agent" : "you", text);
            }
          });
        }

        await room.connect(url, token);
        setStatus("connected");
        room.remoteParticipants.forEach((p) => {
          const st = p.attributes?.[AGENT_STATE];
          if (st) onAgentState(st);
        });

        if (withVoice) {
          try {
            await room.localParticipant.setMicrophoneEnabled(true);
          } catch (e) {
            voiceRef.current = false;
            setVoiceOn(false);
            setError(
              e?.name === "NotAllowedError"
                ? "Microphone access is blocked, so you're in chat mode. Allow it in your browser settings to use voice."
                : "Couldn't start the microphone: " + (e?.message || e)
            );
          }
        }

        timerRef.current = setInterval(() => {
          let agentLvl = 0;
          room.remoteParticipants.forEach((p) => {
            agentLvl = Math.max(agentLvl, p.audioLevel || 0);
          });
          const mine = voiceRef.current ? room.localParticipant.audioLevel || 0 : 0;
          setUserSpeaking(mine > 0.04);
          setLevel(Math.round(Math.max(agentLvl, mine) * 20) / 20);
        }, 120);
      } catch (e) {
        try {
          room.disconnect();
        } catch {}
        cleanup();
        setError(
          "Couldn't connect: " + (e?.message || e) +
            ". Check that the website server and the agent are both running."
        );
      }
    },
    [cleanup, markReady, onAgentState, upsert, getToken]
  );

  const disconnect = useCallback(() => {
    const room = roomRef.current;
    cleanup();
    try {
      room?.disconnect();
    } catch {}
  }, [cleanup]);

  const sendMessage = useCallback(
    (raw) => {
      const text = (raw || "").trim();
      if (!text || !roomRef.current) return;
      setError("");
      setMessages((m) => [...m, { id: nextId(), who: "you", text }]);
      setAwaiting(true);
      if (readyRef.current) deliver(text);
      else pendingRef.current = text;
    },
    [deliver]
  );

  const toggleVoice = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !voiceRef.current;
    try {
      await room.localParticipant.setMicrophoneEnabled(next);
      voiceRef.current = next;
      setVoiceOn(next);
      audioEls.current.forEach((el) => (el.muted = !next));
      setError("");
    } catch (e) {
      setError(
        e?.name === "NotAllowedError"
          ? "Microphone access is blocked. Allow it in your browser settings, or keep typing."
          : "Couldn't switch modes: " + (e?.message || e)
      );
    }
  }, []);

  useEffect(
    () => () => {
      clearInterval(timerRef.current);
      try {
        roomRef.current?.disconnect();
      } catch {}
    },
    []
  );

  return {
    status, messages, voiceOn, agentReady, agentState, awaiting, level, userSpeaking, error,
    connect, disconnect, sendMessage, toggleVoice, clearError: () => setError(""),
  };
}
