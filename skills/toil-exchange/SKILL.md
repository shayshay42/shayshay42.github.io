---
name: toil-exchange
description: Express pre-AI desk work as a run using human task times and metabolic energy. Accept a running pace, optional body weight, and practitioner expertise. Look up METR time horizons by model for benchmark context. Complete the task and append the estimate, or estimate only when asked.
---

# Toil Exchange

Do the work first unless the caller asks for an estimate only. If only part is complete, identify what the estimate covers.

## Settings

Accept settings in ordinary language or as inline options, for example:

```text
$toil-exchange estimate only, pace=5:00/km, weight=75kg, expertise="new to Python". Fix a broken CSV import and test it.
```

- **Pace** defaults to 6:00/km. Accept minutes:seconds per kilometre or mile, or a speed with units. Convert to minutes per kilometre before calculating.
- **Weight** is optional. Accept kg or lb and convert to kg for calories. Omit calories when weight is unspecified.
- **Expertise** defaults to a practitioner experienced in the task's field. Accept a level or a description such as “senior developer, new to this codebase.” Allow time for the specific learning or checks that person would need. Use a supplied or measured time for that person directly. Avoid fixed multipliers by seniority.

## Estimate the human minutes

Estimate the hands-on minutes a person with the specified expertise would need to deliver and check the same result, starting with the user's materials and ordinary pre-AI tools. Exclude unattended builds and waits. Prefer recorded times for comparable work. For a close software benchmark analogue, check the task description and its human baseline against the requested scope and starting materials. Report the task ID and whether its baseline was timed or estimated, if known. For example, Figure 22 records 30.23 minutes for the Markdown debugging task at full credit. Match the task and score threshold, then read `task_time_minutes`. The adjacent `estimated_task_time_minutes` column is a model prediction. Otherwise estimate the work directly. Give a likely time, a plausible range, and the assumption driving it. Accept a caller-supplied time where available. [METR Figure 22 task baselines](https://metr.org/assets/images/q4-2026-capability-update/b4fa274b9e69ca7f.json)

## Look up the model

For a model comparison, use the exact model and variant supplied by the caller or exposed by the runtime. For comparable software work, look up the latest dated METR release with a human-time horizon for that model. Check the METR publication feed for newer horizon data first. Record the source date, suite, success threshold, and reported interval. On an ambiguous or missing match, say so and continue with the human estimate. Preserve a requested historical suite when reproducing a figure. [METR publication feed](https://metr.org/feed.xml) · [Model evaluations](https://metr.org/evaluations/)

The November 20, 2026 release provides a machine-readable lookup. In Figure 10 select the `models` table in the first panel and match the `model` and `series` fields. Read `horizon_minutes` and its `_low_95` and `_high_95` fields. All are minutes at 50% success. The 80% interval on that row expresses uncertainty around the same threshold. The older dashboard has separate 50% and 80% success horizons. [November report](https://metr.org/blog/2026-11-20-q4-2026-capability-update/) · [Figure 10 model data](https://metr.org/assets/images/q4-2026-capability-update/cad6b5d98261f80c.json) · [Historical dashboard](https://metr.org/time-horizons/)

A model horizon describes success across a benchmark suite. Keep it separate from the task estimate and its range. Changing the model alone leaves the manual effort for the same deliverable unchanged. If live lookup is unavailable, label the date of any verified figures or report the lookup as unavailable.

## Convert desk energy to distance

Default to the extra whole-body energy above rest for both activities. One MET is the standard resting metabolic rate. Use 1.3 METs for seated computer work (activity 11582) and 9.3 METs for level running at 6 min/km, or 10 km/h (activity 12050). These are population estimates. A harder reasoning task can take longer while sharing the same desk activity rate. [2024 Adult Compendium, occupation](https://pacompendium.com/occupation/) · [Running](https://pacompendium.com/running/)

For another pace, convert to mph (`60 / pace_min_per_km / 1.609344`) and use the matching level-running entry. For a gap between speed entries, interpolate between the nearest speed boundaries and label the rate approximate. Outside the published speed range, report the equal-time distance and ask for an applicable measured or published running MET to calculate energy.

Let `p` be the pace in min/km, `t` the hands-on minutes, `W` the work MET, and `R` the running MET at that pace:

- **Above-rest energy**, the default: `km = (t / p) × (W − 1) / (R − 1)`.
- **Total energy**, if requested: `km = (t / p) × W / R`. This includes resting energy during each activity.
- **Equal time**, the original exchange if requested: `km = t / p`.

For the same worker and runner, body mass cancels from the distance. If weight is supplied, also report approximate desk-work kcal using `0.0175 × weight_kg × t × (W − 1)` above rest, or `0.0175 × weight_kg × t × W` for total energy. This uses the standard MET convention and about 5 kcal per litre of oxygen. If the task includes another physical activity, use its published MET value for those minutes and sum the energy equivalents. Apply the conversion to each end of the estimated time range. Round to match the uncertainty and use metres for short distances.

Lead with the energy-equivalent run and the human minutes behind it. At the default pace, 60 minutes of seated computer work gives **about 360 m above rest**. A 45–75 minute estimate gives **about 270–450 m**. Add a separate, sourced model benchmark line when applicable.
