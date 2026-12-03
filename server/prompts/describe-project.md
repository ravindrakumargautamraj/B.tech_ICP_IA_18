Write a concise, professional portfolio project description in English for this GitHub repository.
Rules:
- Return strict JSON only matching: {"description":"string <= 220 characters","tags":["1 to 5 short technology tags"]}.
- Plain text only: never include HTML tags, markdown links, or badges.
- Keep the description to 1-2 crisp sentences (max 220 characters) summarizing what the project does and its value.
- Even if the README is missing or written in another language, write the description in English using the repository metadata.
- Tags must be 1 to 5 short, relevant technology or domain names (e.g. "React", "Node.js", "MongoDB").

Project Metadata:
- Name: {{name}}
- GitHub Description: {{description}}
- Primary Language: {{language}}
- Languages: {{languages}}
- Topics: {{topics}}
- Homepage: {{homepage}}

Cleaned README Excerpt (max 6000 chars):
{{readme}}
