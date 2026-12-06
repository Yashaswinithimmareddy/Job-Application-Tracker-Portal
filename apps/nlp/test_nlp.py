from app import extract_skill_set, keywords, match, TextRequest, MatchRequest


def test_keywords_extraction():
    res = keywords(TextRequest(text="Looking for Python, React, PostgreSQL, Docker, AWS and GraphQL"))
    assert "python" in res["skills"]
    assert "react" in res["skills"]
    assert "postgresql" in res["skills"]
    assert "docker" in res["skills"]


def test_resume_match_score():
    res = match(
        MatchRequest(
            jdText="Require Python, Docker, Kubernetes, AWS, Redis",
            resumeText="Experienced in Python, Docker, AWS, React",
        )
    )
    assert res["score"] == 60
    assert res["matchedSkills"] == ["aws", "docker", "python"]
    assert res["missingSkills"] == ["kubernetes", "redis"]
