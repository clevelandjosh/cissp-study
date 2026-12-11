import json
import random
import time
import os

from flask import Flask, render_template, request, session, redirect, url_for, jsonify
from flask_session import Session

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'cissp-certapp-local-dev-secret-key')
app.config['SESSION_TYPE'] = 'filesystem'
app.config['SESSION_FILE_DIR'] = '/tmp/flask_sessions'
app.config['SESSION_PERMANENT'] = False
Session(app)


def load_questions(mode='easy'):
    folder = os.path.dirname(__file__)
    if mode == 'hard':
        files = [f for f in os.listdir(folder) if f.startswith('hard_questions') and f.endswith('.json')]
    else:
        files = [f for f in os.listdir(folder) if f.startswith('questions') and f.endswith('.json')]
    all_questions = []
    for fname in sorted(files):
        path = os.path.join(folder, fname)
        with open(path, 'r') as f:
            questions = json.load(f)
            all_questions.extend(questions)
    return all_questions


# ---------------------------------------------------------------------------
# Pages
# ---------------------------------------------------------------------------

@app.route('/')
def index():
    easy_count = len(load_questions('easy'))
    hard_count = len(load_questions('hard'))
    return render_template('index.html', easy_count=easy_count, hard_count=hard_count)


@app.route('/start', methods=['POST'])
def start():
    time_limit_min = int(request.form.get('time_limit', 30))
    num_questions = int(request.form.get('num_questions', 25))
    mode = request.form.get('mode', 'easy')
    if mode not in ('easy', 'hard'):
        mode = 'easy'

    all_questions = load_questions(mode)
    selected = random.sample(all_questions, min(num_questions, len(all_questions)))

    # Shuffle the answer choices for every question
    test_questions = []
    for q in selected:
        q_copy = {
            'id': q.get('id'),
            'type': q['type'],
            'question': q['question'],
            'explanation': q.get('explanation', ''),
            'domain': q.get('domain', ''),
            'answers': list(q['answers']),
        }
        random.shuffle(q_copy['answers'])
        test_questions.append(q_copy)

    session['test'] = {
        'questions': test_questions,
        'answers': {},          # str(index) -> {selected: [...], correct: bool}
        'start_time': time.time(),
        'time_limit': time_limit_min * 60,   # seconds
    }
    session.modified = True
    return redirect(url_for('test'))


@app.route('/test')
def test():
    if 'test' not in session:
        return redirect(url_for('index'))

    t = session['test']
    elapsed = time.time() - t['start_time']
    remaining = max(0, t['time_limit'] - elapsed)

    if remaining == 0:
        return redirect(url_for('results'))

    return render_template(
        'test.html',
        questions=t['questions'],
        existing_answers=t['answers'],
        remaining=int(remaining),
    )


@app.route('/results')
def results():
    if 'test' not in session:
        return redirect(url_for('index'))

    t = session['test']
    questions = t['questions']
    answers = t['answers']

    results_list = []
    for i, q in enumerate(questions):
        ans = answers.get(str(i), {})
        correct_texts = [a['text'] for a in q['answers'] if a['correct']]
        results_list.append({
            'number': i + 1,
            'question': q['question'],
            'type': q['type'],
            'domain': q.get('domain', ''),
            'your_answers': ans.get('selected', []),
            'correct_answers': correct_texts,
            'is_correct': ans.get('correct', False),
            'answered': str(i) in answers,
            'explanation': q.get('explanation', ''),
        })

    num_answered = len(answers)
    num_correct = sum(1 for v in answers.values() if v['correct'])
    pct = round(num_correct / num_answered * 100, 1) if num_answered > 0 else 0.0

    return render_template(
        'results.html',
        results=results_list,
        num_correct=num_correct,
        num_answered=num_answered,
        total=len(questions),
        percentage=pct,
    )


@app.route('/reset')
def reset():
    session.pop('test', None)
    return redirect(url_for('index'))


# ---------------------------------------------------------------------------
# API endpoints (called by test.js via fetch)
# ---------------------------------------------------------------------------

@app.route('/api/answer', methods=['POST'])
def api_answer():
    if 'test' not in session:
        return jsonify({'error': 'No active test'}), 400

    data = request.get_json(force=True)
    q_index = data.get('question_index')
    selected = data.get('selected', [])   # list of answer text strings

    t = session['test']
    questions = t['questions']

    if q_index is None or q_index < 0 or q_index >= len(questions):
        return jsonify({'error': 'Invalid question index'}), 400

    question = questions[q_index]

    def norm(s):
        return s.strip().lower()

    correct_set = {norm(a['text']) for a in question['answers'] if a['correct']}
    selected_set = {norm(s) for s in selected}
    is_correct = selected_set == correct_set

    t['answers'][str(q_index)] = {
        'selected': selected,
        'correct': is_correct,
    }
    session.modified = True

    num_correct = sum(1 for v in t['answers'].values() if v['correct'])
    num_answered = len(t['answers'])

    return jsonify({
        'correct': is_correct,
        'correct_answers': [a['text'] for a in question['answers'] if a['correct']],
        'explanation': question.get('explanation', ''),
        'num_correct': num_correct,
        'num_answered': num_answered,
    })


@app.route('/api/status')
def api_status():
    if 'test' not in session:
        return jsonify({'error': 'No active test'}), 400

    t = session['test']
    elapsed = time.time() - t['start_time']
    remaining = max(0, t['time_limit'] - elapsed)
    num_answered = len(t['answers'])
    num_correct = sum(1 for v in t['answers'].values() if v['correct'])

    return jsonify({
        'remaining': int(remaining),
        'num_answered': num_answered,
        'num_correct': num_correct,
        'total': len(t['questions']),
    })


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5050, debug=True)
