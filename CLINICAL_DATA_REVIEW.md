# Clinical data review items

This file records items that require department / medical-director verification rather than an automated clinical change.

## Protocol baseline

The medication audit uses the Denver Metro EMS Medical Directors July 2026 protocol set already linked by the application. Department-specific waivers, formulary choices, concentrations, and implementation dates still require local approval.

## Ketamine

The app identifies Ketamine analgesia as department waiver `500:62`, not as a standard 9000-series Denver Metro medication protocol. The existing Ketamine dose, concentration, administration, and repeat logic were not changed during the July 2026 DMP audit. Verify the current department waiver before final approval or publication.

## Epinephrine push-dose preparation

Denver Metro protocol 9120 specifies agency-specific mixing guidance for adult push-dose Epinephrine. The app must not invent a universal department concentration. Confirm the department-approved preparation/mixing method in Admin and during the three-signature medication review.

## Department concentrations

Medication stock concentrations can vary by agency and supplier. The Admin clinical editor supports department-level concentration records, but every concentration change must be checked against the physical medication and local formulary before completing the three-signature review.

## December protocol audit: review before any production deployment

The formulation guards are pathway-specific and reject numeric custom overrides for
the three high-risk products. The applicable book is the [July 2026 Denver Metro
Protocols](https://dmemsmd.org/wp-content/uploads/sites/51/2026/07/DMEMSMD-Protocols-July-2026-FINAL-2026-07-20.pdf).
The changes do not republish or re-approve any local medication record.

| Reference | Sign-off required |
| --- | --- |
| 9120 Epinephrine | Confirm the exact pediatric cutoff (the published text uses strict less-than and greater-than language); the calculator stops at equality. Approve the separate agency push-dose preparation and pediatric Base-directed prepared-solution workflow before enabling an app calculation for either. |
| 9080 / 4150 Calcium | Approve the actual salt labels in the published formulary. Confirm separate-line versus approved flush workflow for concomitant bicarbonate; a shared numerical strength never permits salt substitution. |
| 9090 / 4050 Dextrose | D50 is retired for this department and is excluded from Field Mode, even if present in a legacy release. Verify D10 and neonatal gel using actual stock; confirm neonatal boundary scenarios. |
| 9200 / 4120 Methylprednisolone; 9210 Naloxone | Review age-specific adrenal-crisis and severe-compromise pathways in the clinical editor before publication. |
| 9070 Midazolam | Confirm the small-adult lower-dose decision UI and the pediatric agitation length-based Base-contact gate; do not infer the length band from age or weight. |
| 9045 Droperidol | Reconcile pediatric weight formula versus length/age chart and define the elderly age/frailty policy locally. |
| 9230 Fentanyl | Confirm harder local adult/elderly ceilings and approved route change on repeat. |
| 9030 Amiodarone; 3060 / 9220 Nitroglycerin | Confirm local IO authorization and provider scope/Base-contact workflow, respectively. No approval or scope exception inferred. |
| 500:62 Ketamine; 500:63 TXA | Obtain signed, current agency waivers; verify formulation, dose and monitoring against the documents, particularly the conflicting TXA source. |

Before release, run the same tests against the **actual published department
overrides**, verify online and installed-device offline behavior, and complete
the department's clinical approval process.
