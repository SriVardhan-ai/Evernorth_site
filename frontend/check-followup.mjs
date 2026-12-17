import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { useAssistant } from "./src/hooks/useAssistant.js";
const dom = new JSDOM("<main></main>");
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let chat;
const calls = [];
function Harness() {
  chat = useAssistant(async () => "fixture");
  return null;
}
globalThis.fetch = async (url, options) => {
  assert.equal(url,"/api/chat");
  calls.push(JSON.parse(options.body));
  return {ok:true,json:async () => ({answer:"From server",context:"opaque-id"})};
};
const root = createRoot(document.querySelector("main"));
await act(async () => root.render(React.createElement(Harness)));
await act(async () => chat.sendMessage("Show my latest lab report"));
await act(async () => chat.sendMessage("explain me the simple language"));
assert.equal(chat.messages.at(-1).text,"From server");
assert.deepEqual(calls[1],{message:"explain me the simple language",context:"opaque-id"});
await act(async () => chat.disconnect());
await act(async () => chat.sendMessage("What about that?"));
assert.equal(calls[2].context,null);
await act(async () => root.unmount());
console.log("Follow-up forwarding and reset passed");
