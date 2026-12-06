import json
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SKILL_PAT = re.compile(
    r"\b(python|java|typescript|javascript|sql|react|next\.js|node|nestjs|"
    r"fastapi|docker|kubernetes|aws|gcp|azure|ml|prisma|postgresql|redis|"
    r"bullmq|git|rest|graphql|jest|playwright|ci/cd|data structures|algorithms)\b",
    re.IGNORECASE,
)


def extract_skill_set(text: str) -> list[str]:
    matches = SKILL_PAT.findall(text or "")
    return sorted({m.lower() for m in matches})


def compute_match(jd_text: str, resume_text: str) -> dict:
    jd_skills = set(extract_skill_set(jd_text))
    resume_skills = set(extract_skill_set(resume_text))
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


class NlpHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self._send_json(200, {"status": "ok"})
        return self._send_json(404, {"error": "Not found"})

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        data = json.loads(raw or "{}")
        if self.path == "/keywords":
            return self._send_json(200, {"skills": extract_skill_set(data.get("text", ""))})
        if self.path == "/match":
            return self._send_json(200, compute_match(data.get("jdText", ""), data.get("resumeText", "")))
        return self._send_json(404, {"error": "Not found"})

    def log_message(self, format, *args):
        return


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    server = ThreadingHTTPServer(("127.0.0.1", port), NlpHandler)
    print(f"NLP service listening on http://127.0.0.1:{port}", flush=True)
    server.serve_forever()
