"""Static reference data: sites, plans, lab tests, claim types, names. Everything is fictional."""

SITES = [
    ("hyd-bh", "Banjara Hills Hospital", "Hyderabad"),
    ("hyd-sc", "Secunderabad Medical Centre", "Hyderabad"),
    ("blr-in", "Indiranagar Clinic", "Bengaluru"),
    ("maa-ad", "Adyar Health Centre", "Chennai"),
    ("pnq-ko", "Kothrud Hospital", "Pune"),
]
# per-site population differences make the data non-IID, which is what makes federated learning interesting
SITE_PROFILE = {
    "hyd-bh": dict(age=(44, 12), bmi=(27.0, 4.2), smoker=0.14, risk_shift=0.15, n=150),
    "hyd-sc": dict(age=(50, 11), bmi=(26.0, 4.0), smoker=0.20, risk_shift=0.35, n=110),
    "blr-in": dict(age=(36, 10), bmi=(25.0, 4.0), smoker=0.12, risk_shift=-0.25, n=140),
    "maa-ad": dict(age=(47, 12), bmi=(26.5, 4.4), smoker=0.16, risk_shift=0.05, n=100),
    "pnq-ko": dict(age=(41, 11), bmi=(25.5, 4.1), smoker=0.18, risk_shift=-0.10, n=100),
}

PLANS = [
    dict(id="essential", name="Essential 3L", sum_insured=300000, premium=8499, audience=["individual"], maternity=None, opd=None,
         blurb="Simple, affordable cover for one person.",
         features=["Cashless at network hospitals", "Day-care procedures covered", "Ambulance up to ₹1,500 per event"], sort=1, code="ES"),
    dict(id="select", name="Select 5L", sum_insured=500000, premium=14999, audience=["individual", "family"], maternity=None, opd=None,
         blurb="A balanced plan with a yearly check-up.",
         features=["1 full body check-up a year", "No-claim bonus up to 50%", "10% off Evernorth Home Delivery"], sort=2, code="SL"),
    dict(id="premium", name="Premium 10L", sum_insured=1000000, premium=24999, audience=["family"], maternity=50000, opd=10000,
         blurb="Higher cover with maternity and OPD benefits.",
         features=["Maternity cover of ₹50,000", "OPD benefit of ₹10,000 a year", "Priority claims desk"], sort=3, code="PR"),
    dict(id="elite", name="Elite 25L", sum_insured=2500000, premium=42999, audience=["family"], maternity=100000, opd=25000,
         blurb="Top cover, including treatment abroad.",
         features=["Cover abroad and air ambulance", "Maternity ₹1,00,000, OPD ₹25,000", "Dedicated relationship manager"], sort=4, code="EL"),
    dict(id="senior", name="Senior Care 10L", sum_insured=1000000, premium=31999, audience=["senior"], maternity=None, opd=None,
         blurb="Designed for ages 60 to 80.",
         features=["For ages 60 to 80", "Home nursing, doctor-at-home visits", "Cardiac and bone density screening"], sort=5, code="SC"),
]
PLAN_BY_ID = {p["id"]: p for p in PLANS}

# key, name, unit, ref_low, ref_high, ref_text   (None = no limit on that side)
TESTS = {
    "hba1c":   ("HbA1c", "%", None, 5.6, "Below 5.7"),
    "glucose": ("Fasting glucose", "mg/dL", 70, 99, "70 to 99"),
    "chol":    ("Total cholesterol", "mg/dL", None, 199, "Below 200"),
    "ldl":     ("LDL cholesterol", "mg/dL", None, 99, "Below 100"),
    "hdl":     ("HDL cholesterol", "mg/dL", 40, None, "40 or above"),
    "tg":      ("Triglycerides", "mg/dL", None, 149, "Below 150"),
    "creat":   ("Creatinine", "mg/dL", 0.6, 1.1, "0.6 to 1.1"),
    "hb":      ("Haemoglobin", "g/dL", 12, 15.5, "12 to 15.5"),
    "vitd":    ("Vitamin D", "ng/mL", 30, 100, "30 to 100"),
}

LABS = ["Sunrise Diagnostics", "Lakeview Labs", "Riverside Pathology"]
PANEL_TITLES = ["Diabetes and lipid panel", "Routine health panel", "Annual health panel"]

FIRST_F = ["Ananya", "Priya", "Kavya", "Meera", "Divya", "Sneha", "Lakshmi", "Anjali", "Shruti", "Neha", "Pooja", "Swathi", "Harini", "Radhika", "Aditi", "Nandini", "Ishita", "Tara", "Sana", "Fatima"]
FIRST_M = ["Rohit", "Arjun", "Karthik", "Vikram", "Suresh", "Rahul", "Aditya", "Naveen", "Manoj", "Sanjay", "Pranav", "Imran", "Rajesh", "Varun", "Deepak", "Ashwin", "Kiran", "Mohan", "Siddharth", "Farhan"]
LAST = ["Rao", "Reddy", "Sharma", "Iyer", "Nair", "Menon", "Patel", "Kulkarni", "Naidu", "Verma", "Gupta", "Joshi", "Pillai", "Desai", "Khan", "Das", "Bhat", "Shetty", "Chowdary", "Mehta"]
DOCTORS = ["Dr. Meera Iyer", "Dr. Arvind Rao", "Dr. Sunita Menon", "Dr. Karan Shah", "Dr. Farah Ali", "Dr. Ramesh Nair", "Dr. Lata Kulkarni"]
BLOOD = ["A positive", "A negative", "B positive", "B negative", "O positive", "O negative", "AB positive"]
ALLERGIES = ["Penicillin", "Sulfa drugs", "Peanuts", "Dust mites", "Shellfish", "Latex"]

# (description, providers, claim median, spread, allowed plans or None, base weight)
CLAIM_TYPES = [
    ("Hospital stay: viral fever with dehydration", ["Sunrise Hospital", "Lakeview Hospital", "Riverside Medical Centre"], 58000, 0.45, None, 3),
    ("Hospital stay: appendectomy", ["Sunrise Hospital", "Riverside Medical Centre"], 112000, 0.35, None, 1),
    ("Day-care procedure: cataract surgery", ["Lakeview Eye Centre", "Clearview Eye Hospital"], 52000, 0.2, None, 2),
    ("Day-care procedure: knee arthroscopy", ["Riverside Medical Centre", "Orthocare Clinic"], 88000, 0.25, None, 1),
    ("Annual full body check-up", ["Sunrise Diagnostics", "Lakeview Labs"], 6500, 0.08, {"select", "premium", "elite", "senior"}, 3),
    ("Prescription medicines", ["Greenleaf Pharmacy", "Evernorth Home Delivery"], 5200, 0.5, None, 5),
    ("Diagnostic scan: MRI", ["Sunrise Diagnostics", "Riverside Pathology"], 11500, 0.2, None, 2),
    ("Outpatient consultation", ["Sunrise Hospital", "Lakeview Hospital"], 1400, 0.4, {"premium", "elite"}, 4),
    ("Physiotherapy sessions", ["Orthocare Clinic"], 9000, 0.3, None, 1),
    ("Dental procedure", ["Greenway Dental", "Brightsmile Dental"], 17000, 0.35, None, 2),
    ("Cardiac evaluation and angiography", ["Heartline Cardiac Centre"], 145000, 0.3, None, 1),
]
REJECT_REASONS = [
    "Rejected: routine dental treatment is not covered under this plan unless it follows an accident.",
    "Rejected: the treatment began within the waiting period for this condition.",
    "Rejected: the required discharge summary was not submitted. You can resubmit with the document.",
    "Rejected: this procedure is excluded under the plan terms.",
]
DEDUCTION_REASONS = [
    "{x} was not covered because it is above the plan's room and procedure limit.",
    "{x} of non-medical items were not covered.",
    "{x} was deducted as the co-payment for this claim.",
]
STEPS = ["Submitted", "Documents checked", "Under review", "Decision", "Paid"]
