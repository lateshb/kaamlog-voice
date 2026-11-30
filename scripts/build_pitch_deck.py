from pathlib import Path
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import landscape, A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, KeepTogether

OUT = Path(__file__).resolve().parents[1] / 'output' / 'pdf' / 'kaamlog-pitch-deck.pdf'
OUT.parent.mkdir(parents=True, exist_ok=True)
W, H = landscape(A4)
styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name='DeckTitle', parent=styles['Title'], fontName='Helvetica-Bold', fontSize=32, leading=38, textColor=HexColor('#123B36'), spaceAfter=16))
styles.add(ParagraphStyle(name='DeckSub', parent=styles['BodyText'], fontName='Helvetica', fontSize=16, leading=23, textColor=HexColor('#405257')))
styles.add(ParagraphStyle(name='SlideTitle', parent=styles['Title'], fontName='Helvetica-Bold', fontSize=25, leading=31, textColor=HexColor('#123B36'), spaceAfter=14))
styles.add(ParagraphStyle(name='BodyLarge', parent=styles['BodyText'], fontName='Helvetica', fontSize=15, leading=21, textColor=HexColor('#243235'), spaceAfter=10))
styles.add(ParagraphStyle(name='Small', parent=styles['BodyText'], fontName='Helvetica', fontSize=9, leading=12, textColor=HexColor('#637078')))

slides = [
 ('KaamLog', ['Voice-first construction progress and issue tracking for India', 'Speak what happened on-site. KaamLog turns it into a trackable record.', 'Scaler x Wispr Hackathon Round 2']),
 ('The problem', ['Small construction projects run on calls, WhatsApp and memory.', 'Homeowners who cannot visit daily do not know what is complete, delayed or blocked.', 'Supervisors lose time repeating updates, while issues have no reliable owner or follow-up trail.']),
 ('Who experiences it', ['Primary users: site supervisors, small contractors and workers who report daily site activity.', 'Project owners: self-build homeowners, small contractors managing multiple sites, and small developers.', 'Round 1 context: a MoSPI 2026 pilot estimate cited 98.54 lakh households undertaking construction for own use and 10.27 lakh unincorporated construction agencies. This indicates a large relevant setting, not a forecast of paying customers.']),
 ('KaamLog', ['A mobile-first record for daily construction conversations.', 'A supervisor speaks in Hindi, Hinglish or English.', 'KaamLog keeps the transcript, extracts a draft record, asks the user to confirm it, and creates follow-up issues only after confirmation.']),
 ('Product workflow', ['1. Select the project and tap the microphone.', '2. Speak or type a site update.', '3. Review editable work, area, status, materials and blocker fields.', '4. Save the confirmed record and create an Open issue if needed.', '5. Resolve an issue only after a user adds a resolution note.', '6. Ask the project record what remains pending or what was completed.']),
 ('Why voice first', ['Construction work is hands-on. Typing a form while inspecting work or coordinating labour adds friction.', 'Spoken updates match how site information already moves: short, informal and often mixed Hindi-English.', 'The prototype keeps typing as an accessible fallback when speech recognition is unavailable or uncertain.']),
 ('Working prototype', ['The current build includes multiple projects, area selection, browser speech recognition, audio replay, a manual text fallback, photo attachments, editable confirmation, SQLite persistence, issue comments and record-based voice or text questions.', 'Sample data covers three days, including a reported blocker and a later resolution.', 'The project starts with docker compose up --build and requires no key, account or paid service.']),
 ('Technology and dependencies', ['Frontend: responsive browser UI. Backend: Node.js HTTP API. Data: SQLite in a Docker volume.', 'Voice: Web Speech API when a compatible browser supports it. Risk: availability, accuracy and internet requirements vary by browser.', 'Fallback: manual typing and editable review keep the workflow usable. Extraction uses transparent local rules, so an external AI model is not required.']),
 ('Trust, privacy and resilience', ['KaamLog saves only records users explicitly confirm.', 'It does not invent quantities, owner names, dates or final completion status. Issue matching is a suggestion and resolution requires a note and confirmation.', 'Known prototype limits: browser speech recognition can fail in noisy sites; the user can retry or type. Confirmed updates queue in browser storage when offline. Production would add project access control, encrypted backups, recording consent and retention controls.']),
 ('Launch plan', ['Start with a six-week pilot across 10 local residential construction projects in one city.', 'Recruit through small contractors, building-material suppliers and homeowner referral groups.', 'Measure: 70% of active-site days with an update, 80% of reported issues with an owner and follow-up date, and a 25% reduction in manager time spent chasing updates. These are pilot targets, not current results.']),
 ('Business model and growth', ['Initial pilot: free, supervised onboarding for small contractors and self-build homeowners.', 'Potential paid model: low monthly fee per active project, with a contractor plan for multiple sites.', 'Growth depends on referrals from contractors to homeowners, then repeat use across the contractor’s next projects. Pricing must be tested with users before launch.']),
 ('Submission and next steps', ['Repository: github.com/lateshb/kaamlog-voice', 'Deliverables: public code, Docker run path, three-minute demo video, and this PDF deck.', 'Next build priorities: offline audio transcription, richer mixed-language extraction, production-grade issue matching and role-based access controls.'])
]

def header(canvas, doc):
    canvas.saveState(); canvas.setFillColor(HexColor('#123B36')); canvas.rect(0, H-10*mm, W, 10*mm, fill=1, stroke=0)
    canvas.setFillColor(white); canvas.setFont('Helvetica-Bold', 9); canvas.drawString(16*mm, H-6.5*mm, 'KAAMLOG  |  SCALER x WISPR HACKATHON')
    canvas.setFillColor(HexColor('#637078')); canvas.setFont('Helvetica', 9); canvas.drawRightString(W-16*mm, 10*mm, str(doc.page)); canvas.restoreState()

story=[]
for i,(title,body) in enumerate(slides):
    if i==0:
        story += [Spacer(1,40*mm), Paragraph(title,styles['DeckTitle'])]
        story += [Paragraph(body[0],styles['DeckSub']), Spacer(1,9*mm), Paragraph(body[1],styles['BodyLarge']), Spacer(1,12*mm), Paragraph(body[2],styles['Small'])]
    else:
        story += [Spacer(1,9*mm), Paragraph(title,styles['SlideTitle'])]
        for line in body: story += [Paragraph(line,styles['BodyLarge']), Spacer(1,4*mm)]
    if i < len(slides)-1: story.append(PageBreak())

doc=SimpleDocTemplate(str(OUT),pagesize=landscape(A4),leftMargin=18*mm,rightMargin=18*mm,topMargin=18*mm,bottomMargin=18*mm,title='KaamLog Pitch Deck')
doc.build(story,onFirstPage=header,onLaterPages=header)
print(OUT)
