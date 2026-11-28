# Sprint Log 4 candidate verification

## Release checkpoint

ShanHai Travel · GOAT_666 · November 28, 2026 (Asia/Shanghai). The source
baseline for the acceptance build was local commit
a550c1f133bf3055620680ce15d1341f35d73522.

| Check | Recorded result |
| --- | --- |
| Local API integration | 44 passed, 0 failed, on the Windows loopback acceptance instance. |
| Checkout replay | After a lost create or payment response, retry resolved to the original order. |
| Simulated refund readback | Three CNY 1,280 fixtures retained simulated refunds of CNY 0, CNY 640 and CNY 1,280 across sessions. |
| Windows clean extraction | A fresh directory and empty database started the candidate with 17 tables and 9 destinations. |

The browser, startup and API checks are described in the
[UI report](ui-verification.md), [launcher report](launcher-verification.md)
and [API report](api-verification.md). The offline acceptance package
contains the underlying run outputs. Payments and refunds in this
course demonstration are simulated.
