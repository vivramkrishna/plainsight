# Failures

Append-only. Each entry: wrong behaviour → root cause → fix → measured effect (benchmark delta on **dev** only;
never tune against holdout). Changes smaller than 2 cases are noise (§16.4).

Format:

```
### F-NNN · date · case ids (dev) · family
Wrong:   what happened vs what was expected
Cause:   root cause
Fix:     what changed (commit)
Effect:  bench delta (dev), e.g. task A recall 0.81 → 0.84 (+3 cases), hard-benign FPR unchanged
```

---
