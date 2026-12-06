from nlp_service import compute_match, extract_skill_set


def test_extract_skill_set():
    skills = extract_skill_set("Need TypeScript, Node, NestJS, Prisma, PostgreSQL, Redis, Docker, AWS")
    assert skills == ["aws", "docker", "nestjs", "node", "postgresql", "prisma", "redis", "typescript"]


def test_compute_match():
    result = compute_match(
        "Require Python, Docker, Kubernetes, AWS, Redis",
        "Proficient in Python, Docker, AWS, React",
    )
    assert result["score"] == 60
    assert result["matchedSkills"] == ["aws", "docker", "python"]
    assert result["missingSkills"] == ["kubernetes", "redis"]
