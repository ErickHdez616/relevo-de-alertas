"""Run the browser rules against a small independent reference. Standard library."""
import json
import itertools
from collections import Counter
from pathlib import Path
import subprocess

here = Path(__file__).resolve().parent


def reference(obs, clock):
    # The independent series is already in observation order.
    times = [0, 1, 3, 4, 8]
    if obs[-1] == 0:
        return "clear", []
    run = []
    for tick, bit in zip(reversed(times), reversed(obs)):
        if bit == 0:
            break
        run.insert(0, tick)
    if 8 < clock - 6:
        return "refresh", run
    if 8 - run[0] < 3:
        return "watch", run
    return "visit", run


def cases():
    for reading in itertools.product((0, 1), repeat=5):
        for permutation in itertools.permutations(range(5)):
            for cutoff in (12, 13, 14, 15):
                yield reading, permutation, cutoff


def check():
    series = list(cases())
    block = 320
    requests = [series[i:i+block] for i in range(0, len(series), block)]
    run = subprocess.run(
        ["node", str(here / "replay.mjs")],
        input="".join(json.dumps(q)+"\n" for q in requests),
        capture_output=True, text=True, check=True, timeout=120
    )
    rows = [json.loads(line) for line in run.stdout.splitlines()]
    assert len(rows) == len(requests)+1
    sample = rows.pop()
    answers = [row for batch in rows for row in batch]
    counts = Counter()
    errors = Counter()
    for query, answer in zip(series, answers, strict=True):
        obs, order, at = query
        truth, keep = reference(obs, at)
        last = "open" if obs[order[-1]] else "clear"
        assert answer == [truth, last, keep, True, 1], (query, answer, truth)
        counts[truth] += 1
        if truth == "clear" and last != "clear":
            errors["false_open"] += 1
        if truth != "clear" and last == "clear":
            errors["false_clear"] += 1
    assert len(series) == 32*120*4 == 15360
    assert errors == {"false_open": 3072, "false_clear": 3072}
    assert [e["kind"] for e in sample["history"]] == ["offer", "void", "offer", "accept"]
    assert sample["owner"] == "B"
    assert sample["trace"][-1][2] == {"ok": 30, "collision": 2, "invalid": 1, "repeat": 3}
    print(json.dumps(dict(cases=len(series), states=counts, last_receipt_errors=errors,
                          unchanged_after_one_replay=len(answers), timeline=sample), indent=2))


if __name__ == "__main__":
    check()
