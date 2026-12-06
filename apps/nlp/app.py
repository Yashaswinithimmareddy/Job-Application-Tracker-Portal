import re
from fastapi import FastAPI
from pydantic import BaseModel

SKILL_PAT = re.compile(
    r"\b(python|java|typescript|javascript|sql|react|next\.js|node|nestjs|"
    r"fastapi|docker|kubernetes|aws|gcp|azure|ml|prisma|postgresql|redis|"
    r"bullmq|git|rest|graphql|jest|playwright|ci/cd|data structures|algorithms)\b",
    re.IGNORECASE,
)

app = FastAPI(title="Job Tracker NLP Service", version="1.0.0")


class TextRequest(BaseModel):
    text: str = ""


class MatchRequest(BaseModel):
    jdText: str = ""
    resumeText: str = ""


def extract_skill_set(text: str) -> list[str]:
    matches = SKILL_PAT.findall(text or "")
    normalized = {m.lower() for m in matches}
    return sorted(normalized)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/keywords")
def keywords(req: TextRequest):
    return {"skills": extract_skill_set(req.text)}


@app.post("/match")
def match(req: MatchRequest):
    jd_skills = set(extract_skill_set(req.jdText))
    resume_skills = set(extract_skill_set(req.resumeText))
    matched = sorted(jd_skills & resume_skills)
    missing = sorted(jd_skills - resume_skills)
    score = round((len(matched) / len(jd_skills)) * 100) if jd_skills else 0
    return {
        "score": score,
        "matchedSkills": matched,
        "missingSkills": missing,
        "jdSkillCount": len(jd_skills),
        "resumeSkillCount": len(resume_skills),
    }
