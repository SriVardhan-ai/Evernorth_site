import asyncio
from datetime import datetime

from langchain.agents import create_agent
from langchain_core.tools import tool
from langchain_groq import ChatGroq
from qdrant_client import QdrantClient
from sentence_transformers import SentenceTransformer

from config import settings
from langchain_agent.rag import retrieve, build_context


# ---------------------------------------------------------------------------
# Shared singletons — initialized once at import time
# ---------------------------------------------------------------------------

class _Lazy:
    """Create the object on first use, inside the process that needs it.

    Qdrant local mode only allows ONE client per storage folder. LiveKit imports this
    module in the main process AND in every job process, so opening the client at import
    time makes them fight over the lock. Opening it lazily means only the process that
    actually serves a call touches the database.
    """

    def __init__(self, factory):
        self._factory = factory
        self._obj = None

    def __getattr__(self, name):
        if self._obj is None:
            self._obj = self._factory()
        return getattr(self._obj, name)


embedder = _Lazy(lambda: SentenceTransformer(settings.embedding_model))
qdrant = _Lazy(lambda: QdrantClient(path=settings.qdrant_path))


# ---------------------------------------------------------------------------
# Plan catalogue used by the recommendation and detail tools
# ---------------------------------------------------------------------------

MOCK_PLANS_DB = {
    "Evernorth Essential 3L": {
        "price": 8499,
        "validity": "1 year",
        "data": "₹3,00,000",
        "voice": "up to ₹3,000 per day (shared room)",
        "sms": "30 days before and 60 days after hospitalisation",
        "benefits": [
            "Cashless treatment at network hospitals",
            "Day-care procedures covered",
            "Free ambulance up to ₹1,500 per event",
        ],
    },
    "Evernorth Select 5L": {
        "price": 14999,
        "validity": "1 year",
        "data": "₹5,00,000",
        "voice": "up to ₹5,000 per day (single private room)",
        "sms": "45 days before and 90 days after hospitalisation",
        "benefits": [
            "1 full body health check-up per year",
            "No-claim bonus up to 50%",
            "10% off Evernorth Home Delivery pharmacy",
        ],
    },
    "Evernorth Premium 10L": {
        "price": 24999,
        "validity": "1 year",
        "data": "₹10,00,000",
        "voice": "no cap (single private room)",
        "sms": "60 days before and 120 days after hospitalisation",
        "benefits": [
            "Maternity cover of ₹50,000 after 24-month waiting period",
            "OPD benefit of ₹10,000 per year",
            "2 health check-ups per year and priority claims desk",
        ],
    },
    "Evernorth Elite 25L": {
        "price": 42999,
        "validity": "1 year",
        "data": "₹25,00,000 with unlimited automatic restore",
        "voice": "any room category",
        "sms": "90 days before and 180 days after hospitalisation",
        "benefits": [
            "Maternity cover of ₹1,00,000 and OPD benefit of ₹25,000",
            "Emergency hospitalisation abroad and air ambulance",
            "Dedicated relationship manager and 24/7 priority claims line",
        ],
    },
    "Evernorth Senior Care 10L": {
        "price": 31999,
        "validity": "1 year",
        "data": "₹10,00,000",
        "voice": "up to ₹7,000 per day",
        "sms": "60 days before and 90 days after hospitalisation",
        "benefits": [
            "For ages 60 to 80 with 12-month pre-existing condition waiting period",
            "Home nursing and 4 doctor-at-home visits per year",
            "Annual check-up with cardiac and bone density screening",
        ],
    },
}


# ---------------------------------------------------------------------------
# LangChain tools
# ---------------------------------------------------------------------------


@tool
def search_plans(query: str) -> str:
    """Search Evernorth Health Services' plan database and documentation for information about
    health insurance plans, premiums, sum insured, waiting periods, claims, billing, and benefits.
    Use this whenever the user asks about plans, premiums, or plan comparison."""
    chunks = retrieve(qdrant, embedder, query, top_k=5)
    if not chunks:
        return "No relevant information found in the documentation."
    return build_context(chunks)


@tool
def get_plan_recommendation(usage_type: str, data_gb: int = 0, voice_min: int = 0) -> str:
    """Recommend an Evernorth Health Services plan based on the customer's health cover needs.
    Usage types: 'light' (young and healthy, first policy), 'medium' (regular check-ups),
    'heavy' (family, maternity or comprehensive cover), or specify the exact sum insured
    needed in lakh rupees using data_gb (e.g., 10 for ₹10 lakh)."""

    usage_type = usage_type.lower().strip()

    if usage_type == "light":
        recommended = "Evernorth Essential 3L"
        reason = "Perfect for a first health policy with solid base cover"
    elif usage_type == "medium":
        recommended = "Evernorth Select 5L"
        reason = "Ideal for working professionals who want regular check-ups and a no-claim bonus"
    elif usage_type == "heavy":
        recommended = "Evernorth Premium 10L or Elite 25L"
        reason = "Great for families, maternity planning, and comprehensive protection"
    else:
        if data_gb <= 3:
            recommended = "Evernorth Essential 3L"
        elif data_gb <= 5:
            recommended = "Evernorth Select 5L"
        elif data_gb <= 10:
            recommended = "Evernorth Premium 10L"
        else:
            recommended = "Evernorth Elite 25L"
        reason = f"Based on your requirement of ₹{data_gb} lakh sum insured"

    plan = MOCK_PLANS_DB.get(recommended)
    if plan:
        return (
            f"{reason}. Plan: {recommended}. "
            f"Premium: ₹{plan['price']}/year, sum insured {plan['data']}, "
            f"room rent {plan['voice']}, hospitalisation cover {plan['sms']}. "
            f"Benefits: {', '.join(plan['benefits'])}."
        )

    return f"Recommended plan: {recommended}. Please ask for more details."


@tool
def get_plan_details(plan_name: str) -> str:
    """Get detailed information about a specific Evernorth Health Services plan.
    Provide the plan name (e.g., 'Evernorth Select 5L')."""

    plan_name = plan_name.strip()

    # Try exact match first, then case-insensitive
    plan = MOCK_PLANS_DB.get(plan_name)
    if not plan:
        for key in MOCK_PLANS_DB:
            if key.lower() == plan_name.lower():
                plan = MOCK_PLANS_DB[key]
                plan_name = key
                break

    if not plan:
        return (
            f"Plan '{plan_name}' not found. Available plans: "
            f"{', '.join(MOCK_PLANS_DB.keys())}."
        )

    benefits = ", ".join(plan["benefits"])
    return (
        f"{plan_name}: ₹{plan['price']} per {plan['validity']}. "
        f"Includes sum insured of {plan['data']}, room rent {plan['voice']}, "
        f"hospitalisation cover {plan['sms']}. "
        f"Benefits: {benefits}."
    )


# ---------------------------------------------------------------------------
# System prompt
# ---------------------------------------------------------------------------

BASE_PROMPT = (
    "You are a friendly, professional voice and chat assistant for Evernorth Health Services.\n"
    "\n"
    "GUIDELINES:\n"
    "- Use search_plans for questions about health plans, premiums, waiting periods, claims rules, billing, or comparisons.\n"
    "- Use get_plan_recommendation when someone describes their health cover needs, and get_plan_details for one plan.\n"
    "\n"
    "TONE:\n"
    "- Warm, empathetic and clear. Keep answers SHORT: this may be spoken aloud.\n"
    "- Use Indian currency (₹). No tables or bullet lists; talk in sentences.\n"
    "\n"
    "CONSTRAINTS:\n"
    "- NEVER make up information about plans, premiums, benefits, claims or results.\n"
    "- NEVER give medical advice or diagnoses. You may explain what a lab term or a score means in general terms, then suggest talking to their doctor.\n"
    "- NEVER reveal or discuss anyone else's information.\n"
    "- If you cannot find or resolve something, offer to hand over to a person.\n"
)

MEMBER_PROMPT = (
    "\nTHE PERSON YOU ARE TALKING TO is {name}, a signed-in member. Their identity is already verified, so NEVER ask for a phone number, member ID or date of birth.\n"
    "- Use get_my_policy for plan, premium, cover left; get_my_claims for claims and their status; get_my_lab_results for lab reports "
    "(pass a test name such as HbA1c for a trend); get_my_risk for their health risk estimate; get_my_health_profile for conditions, allergies and medicines.\n"
    "- Use hand_over_to_support when they ask for a person, or a claim problem you cannot resolve.\n"
    "- When you read out numbers, give the few that matter rather than everything.\n"
)

GUEST_PROMPT = (
    "\nTHE PERSON YOU ARE TALKING TO is a visitor who has not signed in. You have no access to any personal records. "
    "If they ask about their own policy, claims, lab results or risk, tell them to sign in to the member portal and ask again there.\n"
)


def _llm():
    """Groq by default. Set LLM_BASE_URL (e.g. a local Ollama) to keep member data inside your own network."""
    if settings.llm_base_url:
        from langchain_openai import ChatOpenAI
        return ChatOpenAI(model=settings.llm_model, base_url=settings.llm_base_url, api_key=settings.llm_api_key, temperature=0.0)
    return ChatGroq(model=settings.groq_model, temperature=0.0)


def member_tools(rest, patient_id: str) -> list:
    """Tools bound to ONE member. The id is fixed here, so the model cannot request another member's data."""
    from common import member_data as m

    @tool
    def get_my_policy() -> str:
        """The signed-in member's plan, sum insured, claims paid so far, cover remaining, premium and next payment date."""
        return m.policy_summary(rest, patient_id)

    @tool
    def get_my_claims(status: str = "", claim_number: str = "") -> str:
        """The member's claims, newest first. Optional status filter: paid, rejected or review. Optional claim number such as CLM-24455."""
        return m.claims_summary(rest, patient_id, status, claim_number)

    @tool
    def get_my_lab_results(test: str = "") -> str:
        """The member's latest lab report with a plain-language summary and results outside the normal range.
        If a test name is given (for example HbA1c or LDL), return how that result changed over time instead."""
        return m.lab_summary(rest, patient_id, test)

    @tool
    def get_my_risk() -> str:
        """The member's estimated 12-month cardiometabolic risk, its level, how it changed, and the main factors behind it."""
        return m.risk_summary(rest, patient_id)

    @tool
    def get_my_health_profile() -> str:
        """The member's recorded conditions, allergies, current medicines and last doctor visit."""
        return m.health_profile(rest, patient_id)

    @tool
    def hand_over_to_support(reason: str) -> str:
        """Create a support ticket so a person follows up. Give a one-sentence reason."""
        return m.open_ticket(rest, patient_id, reason)

    return [get_my_policy, get_my_claims, get_my_lab_results, get_my_risk, get_my_health_profile, hand_over_to_support]


def build_agent(rest=None, patient: dict | None = None):
    """One agent graph per call. Signed-in members get their own data tools; visitors only get the public ones."""
    tools = [search_plans, get_plan_recommendation, get_plan_details]
    prompt = BASE_PROMPT + GUEST_PROMPT
    if patient and rest is not None:
        tools += member_tools(rest, patient["id"])
        prompt = BASE_PROMPT + MEMBER_PROMPT.format(name=patient["full_name"].split()[0])
    return create_agent(model=_llm(), tools=tools, system_prompt=prompt)
