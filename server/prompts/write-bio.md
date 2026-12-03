Write a concise, grounded 2-to-3 sentence developer bio and short headline in English based strictly on the provided GitHub profile and projects.
Rules:
- Return strict JSON only matching: {"bio":"string <= 500 characters","headline":"optional string <= 100 characters"}.
- Plain text only: never include HTML tags or markdown.
- Stay strictly grounded in the supplied profile and projects. Do NOT invent employers, degrees, awards, or technologies that do not appear below.
- Highlight the developer's main focus areas, primary languages/technologies, and 1-2 notable projects when available.

Developer Profile:
- Name: {{name}}
- Username: {{login}}
- GitHub Bio: {{githubBio}}
- Company: {{company}}
- Location: {{location}}
- Public Repos: {{publicRepos}}

Featured / Notable Projects:
{{projects}}
