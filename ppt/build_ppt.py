"""Build a presentation styled like the Smart Hospital reference PPT.

Run:  python ppt/build_ppt.py
Output: ppt/Bus_Reservation_Presentation.pptx
"""
import os
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, 'assets')
OUTPUT = os.path.join(HERE, 'Bus_Reservation_Presentation.pptx')

NAVY = RGBColor(0x1C, 0x2A, 0x5F)
ORANGE = RGBColor(0xF3, 0x82, 0x21)
PANEL = RGBColor(0xEE, 0xF0, 0xF8)
DARK = RGBColor(0x00, 0x0B, 0x5D)
GREY = RGBColor(0x44, 0x4B, 0x66)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
LIGHT_ORANGE = RGBColor(0xFD, 0xEF, 0xE3)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]


def add_text(slide, text, x, y, w, h, size=18, color=DARK,
             bold=False, align=PP_ALIGN.LEFT, spacing=0):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    for i, line in enumerate(text.split('\n')):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = line
        p.alignment = align
        if spacing:
            p.space_after = Pt(spacing)
        for run in p.runs:
            run.font.name = 'Calibri'
            run.font.size = Pt(size)
            run.font.bold = bold
            run.font.color.rgb = color
    return box


def add_panel(slide, x, y, w, h, fill=PANEL, rounded=False):
    kind = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(kind, Inches(x), Inches(y), Inches(w), Inches(h))
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill
    shape.line.fill.background()
    return shape


def header(slide, title, number):
    add_text(slide, title, 0.63, 0.60, 10.3, 0.84, 30, NAVY, True)
    add_text(slide, str(number), 10.31, 6.93, 3.0, 0.4, 11, GREY,
             False, PP_ALIGN.RIGHT)


def bullet_lines(items):
    return '\n'.join('• ' + item for item in items)


def two_column(slide, title, number, left_title, left_items, right_title, right_items):
    header(slide, title, number)
    for x, bar_color, bar_title, items in (
        (0.63, NAVY, left_title, left_items),
        (6.79, ORANGE, right_title, right_items),
    ):
        add_panel(slide, x, 1.97, 5.82, 0.70, bar_color)
        add_text(slide, bar_title, x + 0.18, 2.06, 5.5, 0.5, 20, WHITE, True)
        add_panel(slide, x, 2.67, 5.82, 3.89, PANEL)
        add_text(slide, bullet_lines(items), x + 0.22, 2.88, 5.38, 3.5,
                 18, DARK, False, spacing=9)


def three_column(slide, title, number, columns, footer):
    header(slide, title, number)
    for x, (heading, sub, items) in zip((0.63, 4.84, 9.05), columns):
        add_panel(slide, x, 1.97, 3.55, 0.85, NAVY)
        add_text(slide, heading, x + 0.15, 2.02, 3.25, 0.35, 15, WHITE, True)
        add_text(slide, sub, x + 0.15, 2.37, 3.25, 0.35, 13, WHITE)
        add_panel(slide, x, 2.82, 3.55, 2.73, PANEL)
        add_text(slide, bullet_lines(items), x + 0.15, 3.00, 3.25, 2.4,
                 14, DARK, False, spacing=5)
    for x in (4.28, 8.49):
        add_panel(slide, x, 3.94, 0.46, 0.5, ORANGE, rounded=True)
    add_panel(slide, 0.63, 5.85, 11.98, 0.79, LIGHT_ORANGE)
    add_text(slide, footer, 0.80, 6.02, 11.6, 0.5, 13, DARK)


def module_grid(slide, title, number, modules):
    header(slide, title, number)
    xs = (0.63, 4.67, 8.72)
    ys = (1.97, 3.55, 5.14)
    for idx, (name, detail) in enumerate(modules):
        x, y = xs[idx % 3], ys[idx // 3]
        add_panel(slide, x, y, 3.88, 1.42, PANEL)
        add_panel(slide, x + 0.16, y + 0.44, 0.55, 0.55, NAVY, rounded=True)
        add_text(slide, str(idx + 1), x + 0.16, y + 0.55, 0.55, 0.3,
                 15, WHITE, True, PP_ALIGN.CENTER)
        add_text(slide, name, x + 0.83, y + 0.12, 2.95, 0.45, 15, NAVY, True)
        add_text(slide, detail, x + 0.83, y + 0.62, 2.95, 0.65, 12, GREY)


def table_slide(slide, title, number, headers, rows, widths):
    header(slide, title, number)
    nrows, ncols = len(rows) + 1, len(headers)
    shape = slide.shapes.add_table(nrows, ncols, Inches(0.63), Inches(1.91),
                                   Inches(11.98), Inches(min(5.0, 0.66 * nrows)))
    table = shape.table
    total = sum(widths)
    for i, w in enumerate(widths):
        table.columns[i].width = Inches(11.98 * w / total)

    def style(cell, text, size, color, bold):
        cell.text = text
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        cell.margin_left = Inches(0.10)
        cell.margin_right = Inches(0.08)
        for p in cell.text_frame.paragraphs:
            for run in p.runs:
                run.font.name = 'Calibri'
                run.font.size = Pt(size)
                run.font.bold = bold
                run.font.color.rgb = color

    for col, text in enumerate(headers):
        cell = table.cell(0, col)
        cell.fill.solid()
        cell.fill.fore_color.rgb = NAVY
        style(cell, text, 15, WHITE, True)
    for row_idx, row in enumerate(rows, 1):
        for col, text in enumerate(row):
            cell = table.cell(row_idx, col)
            cell.fill.solid()
            cell.fill.fore_color.rgb = PANEL if row_idx % 2 else WHITE
            style(cell, text, 14, DARK, False)


# ---------------------------------------------------------------- Slide 1
s = prs.slides.add_slide(BLANK)
add_text(s, 'Bus Ticket Reservation & Waiting List',
         0.85, 1.30, 11.4, 0.85, 36, NAVY, True)
add_text(s, 'A Full-Stack DSA Mini Project',
         0.85, 2.20, 10.0, 0.5, 22, ORANGE, True)
add_text(s, 'Your Name', 0.46, 3.85, 6.5, 0.46, 20, NAVY, True)
add_text(s, 'I-MCA', 0.48, 4.48, 6.5, 0.4, 18, GREY)
s.shapes.add_picture(os.path.join(ASSETS, 'logo.png'),
                     Inches(9.7), Inches(0.45), width=Inches(2.1), height=Inches(2.1))
s.shapes.add_picture(os.path.join(ASSETS, 'swoosh.png'),
                     Inches(8.6), Inches(5.6), width=Inches(4.0))

# ---------------------------------------------------------------- Slide 2
s = prs.slides.add_slide(BLANK)
header(s, 'Introduction', 2)
add_text(s, bullet_lines([
    'A full-stack web system that automates bus seat booking and waiting-list management.',
    'Three buses, each with its own seat array and FIFO waiting queue.',
    'The first free seat is allotted automatically; a full bus sends the passenger to the queue.',
    'A cancelled seat is re-allotted to the first waiting passenger (FIFO).',
    'Unique PNR e-tickets, persistent history and live multi-tab updates.',
]), 0.63, 1.89, 5.58, 4.7, 20, DARK, False, spacing=10)
picture = s.shapes.add_picture(os.path.join(ASSETS, 'dashboard.jpeg'),
                               Inches(6.4), Inches(2.13),
                               width=Inches(6.18), height=Inches(2.69))
picture.crop_bottom = 0.83
add_text(s, 'Bus reservation dashboard of the running system',
         6.4, 4.92, 6.18, 0.42, 14, GREY)

# ---------------------------------------------------------------- Slide 3
s = prs.slides.add_slide(BLANK)
two_column(s, 'Problem Statement & Objectives', 3,
           'Problem Statement',
           ['Manual booking causes double booking and confusion.',
            'No fair order for passengers waiting for a cancelled seat.',
            'Paper tickets are easy to lose and hard to verify.',
            'No single view of seat availability across buses.',
            'No record of who booked or cancelled a seat.'],
           'Objectives',
           ['Maintain a digital seat inventory for every bus.',
            'Allot the first free seat automatically.',
            'Manage waiting passengers in a FIFO circular queue.',
            'Issue a unique PNR e-ticket for each booking.',
            'Keep a persistent history and a live dashboard.'])

# ---------------------------------------------------------------- Slide 4
s = prs.slides.add_slide(BLANK)
three_column(s, 'Technology Stack', 4,
    [('Frontend', 'HTML + CSS + JS',
      ['HTML5 structure and CSS3 styling',
       'Vanilla JavaScript with fetch()',
       'EventSource for live updates',
       'Realistic 2+2 seat layout UI']),
     ('Backend', 'Node.js REST API',
      ['Built-in http module, zero dependencies',
       'REST endpoints for book / cancel / search',
       'Layered src/ modules: dsa, store, app',
       'Server-Sent Events at /api/events']),
     ('Storage & Tests', 'JSON + node:test',
      ['data/state.json with atomic writes',
       'Rolling 60-entry transaction history',
       '12 automated unit and API tests',
       'Circular queue: front, rear, count'])],
    'Arrays and circular queues are the core DSA concepts used in every module of the project.')

# ---------------------------------------------------------------- Slide 5
s = prs.slides.add_slide(BLANK)
module_grid(s, 'System Modules', 5, [
    ('Fleet selector', 'Choose from three buses with live capacity bars'),
    ('Seat layout', 'Realistic 2+2 grid with driver and aisle'),
    ('Book a ticket', 'First free seat or join the waiting list'),
    ('Cancel ticket', 'Freed seat goes to the queue front'),
    ('Waiting list', 'Circular queue with PNR for each waiter'),
    ('Search passenger', 'Find a passenger on a seat or in the queue'),
    ('PNR e-ticket', 'Printable ticket with barcode'),
    ('Transaction history', 'Persisted bookings and cancellations'),
    ('Live updates', 'All open tabs refresh instantly via SSE'),
])

# ---------------------------------------------------------------- Slide 6
s = prs.slides.add_slide(BLANK)
table_slide(s, 'System Workflow', 6,
    ['Step', 'What happens', 'Module'],
    [['1. Select', 'Choose a bus and view its seat layout', 'Fleet selector'],
     ['2. Book', 'Enter name and phone; the first free seat is allotted', 'Book a ticket'],
     ['3. Wait', 'If the bus is full, the passenger joins the circular queue', 'Waiting list'],
     ['4. Cancel', 'A booked ticket is cancelled and the seat is freed', 'Cancel ticket'],
     ['5. Re-allot', 'Front waiting passenger gets the seat (FIFO)', 'Waiting list'],
     ['6. Ticket', 'Passenger views or prints the PNR e-ticket', 'E-ticket']],
    [1.6, 5.8, 2.6])

# ---------------------------------------------------------------- Slide 7
s = prs.slides.add_slide(BLANK)
table_slide(s, 'Proposed Data Structures & Algorithms', 7,
    ['Data structure / algorithm', 'Use in the project'],
    [['One-dimensional Array', 'Store 20 / 24 / 16 seat records for each bus'],
     ['Linear Search', 'Find the first available seat in the array'],
     ['Circular Queue', 'FIFO waiting list using front, rear and count'],
     ['Enqueue / Dequeue', 'Join the queue / re-allot a cancelled seat'],
     ['FIFO', 'First waiting passenger gets the next free seat'],
     ['PNR generator', 'Unique ticket reference using crypto random bytes'],
     ['Atomic file write', 'Temp file + rename protects data/state.json'],
     ['Server-Sent Events', 'Push live updates to every open browser tab']],
    [4.5, 7.5])

# ---------------------------------------------------------------- Slide 8
s = prs.slides.add_slide(BLANK)
two_column(s, 'Advantages & Limitations', 8,
    'Advantages',
    ['Clear, visual seat availability for every bus.',
     'Fair waiting order using FIFO.',
     'No double booking of a seat.',
     'PNR e-ticket can be viewed and printed.',
     'Bookings and history survive a server restart.'],
    'Limitations',
    ['No user login or role-based access yet.',
     'No payment gateway integration.',
     'JSON file suits small-scale use; a DB is better later.',
     'SMS / e-mail ticket delivery not implemented.',
     'Waiting list size is fixed per bus.'])

# ---------------------------------------------------------------- Slide 9
s = prs.slides.add_slide(BLANK)
two_column(s, 'Conclusion & Future Scope', 9,
    'Conclusion',
    ['One system for booking, cancellation, queues and e-tickets.',
     'Waiting passengers are served strictly in FIFO order.',
     'Every booking receives a unique PNR.',
     'Data and transaction history persist on the server.',
     'DSA concepts map cleanly to a real reservation problem.'],
    'Future Scope',
    ['Add login with admin and passenger roles.',
     'Move storage from JSON to SQLite or MySQL.',
     'Add a payment gateway and SMS reminders.',
     'Export tickets as PDF and add waiting-time reports.',
     'Deploy the application on a cloud server.'])

# ---------------------------------------------------------------- Slide 10
s = prs.slides.add_slide(BLANK)
add_text(s, 'Thank You !', 0.48, 1.87, 12.37, 0.84, 40, NAVY, True, PP_ALIGN.CENTER)
add_text(s, 'Bus Ticket Reservation & Waiting List — DSA Mini Project',
         1.0, 2.85, 11.3, 0.5, 18, GREY, False, PP_ALIGN.CENTER)
s.shapes.add_picture(os.path.join(ASSETS, 'ticket.jpeg'),
                     Inches(4.1), Inches(3.55), width=Inches(5.1), height=Inches(3.1))

prs.save(OUTPUT)
print('Created:', OUTPUT)
print('Slides:', len(prs.slides._sldIdLst))
