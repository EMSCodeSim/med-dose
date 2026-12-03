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


## Department formulary restriction

D50 is retired for this department. Do not enable a D50 pathway or stock
option. Field Mode excludes the retired product even if an older published
record includes it. The regional protocol reference is unchanged.

The safeguards release does not resolve the separate clinical review of
age-specific methylprednisolone or naloxone rules, midazolam, droperidol,
fentanyl, or the ketamine/TXA waivers. Do not publish changes to medication
records until the department approves the actual release data.
