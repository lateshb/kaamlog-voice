# KaamLog: 3-minute demo script

## 0:00-0:18 - Problem

"On a construction site, updates live in calls, WhatsApp messages and memory. A homeowner has to chase the supervisor to know what is complete, what is delayed, and who is following up. KaamLog makes that site update a voice-first record."

Show the KaamLog dashboard on a phone-sized browser window. Point to the recent updates and open issue.

## 0:18-0:35 - Voice-first interaction

"A supervisor selects the project and optional work area, then starts with one large microphone button. KaamLog supports Hindi, Hinglish and English. If speech recognition is unavailable, they can type instead, so the workflow never blocks."

Select Hindi/Hinglish. Tap the microphone. If live speech is unreliable during recording, use the text fallback and say so briefly.

## 0:35-1:05 - Record the update

Say or paste:

> Aaj first floor pe slab casting complete hua. 20 cement bags use hue. Bathroom 2 ka plumbing pending hai because pipes abhi deliver nahi hue.

"KaamLog keeps the original words and uses local rules to recognise work, area, material quantity and a possible blocker. No API key or paid model is needed for the prototype."

Click **Review update**.

## 1:05-1:35 - Confirm before saving

"It never silently saves an AI guess. The supervisor can correct the activity, floor, status and material use. Because there is a blocker, KaamLog proposes a follow-up. The user can add an owner and due date only if they know them."

Show the editable review fields and the uncertainty cue if it appears. Attach one photo, add `Ramesh`, set High priority and add a follow-up date. Click **Confirm and save**.

## 1:35-2:05 - Track the issue

"The update enters the site history and the blocker becomes an Open issue. The issue retains its owner, priority, due date and attached site evidence. The dashboard now gives the owner one place to see progress and pending work."

Scroll to the new issue and show it as Open.

## 2:05-2:35 - Close the loop

Say or paste:

> Pipes aa gaye aur bathroom 2 ka plumbing complete ho gaya.

Review and save it. Then click **Mark resolved** on the related issue and add the resolution note: `Pipes delivered; plumbing completed.`

"KaamLog suggests a matching unresolved issue, but does not close it automatically. The user ticks the confirmation and adds the resolution note."

## 2:35-2:55 - Ask the project record

Ask by voice: `Mere ghar mein kya pending hai?`

"Owners can ask a short question and KaamLog answers from saved project records, with the recent records shown as support."

## 2:55-3:00 - Close

"KaamLog turns a 30-second site conversation into progress, accountability and a searchable project memory."

## Recording checklist

- Use `docker compose up --build` before recording.
- Start with the clean seeded project.
- Record in Chrome for browser speech recognition, or use the visible text fallback if microphone input is inconsistent.
- Keep the video under 3:00 and export it as Unlisted or Public on YouTube.
- Show only the product and the complete voice-to-resolution workflow.
