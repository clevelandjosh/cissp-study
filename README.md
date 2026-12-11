# CISSP Exam Prep

A Flask-based web application for practicing CISSP (Certified Information Systems Security Professional) exam questions. Questions cover all 8 CISSP CBK domains as defined by (ISC)².

## Features

- **800 (1600 if you count hard mode as another) exam-style practice questions** across all 8 CISSP CBK domains
- Both single-answer and multiple-answer question types
- Configurable number of questions per session (default: 25)
- Configurable time limit (default: 30 minutes)
- Randomized answer ordering to prevent rote memorization
- Detailed explanations for every question and answer choice
- Domain-tagged questions for targeted study
- Score summary with domain breakdown upon completion

## CISSP Domain Coverage

| File | Domain | Questions |
|------|--------|-----------|
| `questions.json` | Domain 1 – Security and Risk Management | 100 |
| `questions_2.json` | Domain 2 – Asset Security | 100 |
| `questions_3.json` | Domain 3 – Security Architecture and Engineering | 100 |
| `questions_4.json` | Domain 4 – Communication and Network Security | 100 |
| `questions_5.json` | Domain 5 – Identity and Access Management (IAM) | 100 |
| `questions_6.json` | Domain 6 – Security Assessment and Testing | 100 |
| `questions_7.json` | Domain 7 – Security Operations | 100 |
| `questions_8.json` | Domain 8 – Software Development Security | 100 |

## Running Locally (Python/Flask)

### Prerequisites

- Python 3.9+
- pip

### Install dependencies

```bash
pip install -r requirements.txt
```

### Start the application

```bash
python app.py
```

The application will be available at `http://localhost:5050`.

## Running with Docker

### Build and start with Docker Compose

```bash
docker-compose up --build
```

The application will be available at `http://localhost:5050`.

### Stop

```bash
docker-compose down
```

## Running with Docker (without Compose)

```bash
docker build -t cissp .
docker run -p 5050:5050 cissp
```

## Question Format

Questions are stored in JSON files with the following schema:

```json
{
  "id": 101,
  "domain": "Domain 1 – Security and Risk Management",
  "type": "single",
  "question": "Question text here",
  "answers": [
    { "text": "Correct answer", "correct": true },
    { "text": "Distractor 1", "correct": false },
    { "text": "Distractor 2", "correct": false },
    { "text": "Distractor 3", "correct": false }
  ],
  "explanation": "Detailed explanation of why the correct answer is correct and why distractors are wrong."
}
```

- `type` is either `"single"` (one correct answer) or `"multiple"` (multiple correct answers)
- Answers are shuffled randomly each session

## Attribution

Question content developed using study material from:

**[CISSP-Study-Resources](https://github.com/jefferywmoore/CISSP-Study-Resources)** by [jefferywmoore](https://github.com/jefferywmoore)  
Licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)

## License

This project is for educational use. Question explanations and application code are original work. See attribution above for source study material.
