"""Rebuild the fictional Copper Wren PDFs and portal data from the repo root with PyMuPDF."""
import calendar
import datetime
import json
from pathlib import Path

import pymupdf as pdf

# Each entry gives the start, finish, unpaid minutes and station for a sample shift.
shifts = {
    "H": ("10:30", "16:00", 0, "Lunch bookings"),
    "U": ("15:00", "22:00", 30, "Dining room"),
    "V": ("11:00", "19:30", 30, "Sunday service"),
    "N": ("08:00", "12:00", 0, "Beer delivery"),
    "I": ("09:00", "14:30", 0, "Stock & lines"),
    "J": ("14:30", "22:30", 30, "Cellar & bar"),
    "B": ("16:30", "23:00", 30, "Bar close"),
    "F": ("11:30", "17:00", 0, "Lunch floor"),
    "G": ("12:00", "19:30", 30, "Beer garden"),
    "R": ("11:00", "18:00", 30, "Sunday roasts"),
    "C": ("15:00", "23:30", 30, "Bar & cellar"),
    "P": ("17:30", "23:30", 0, "Party bar"),
    "L": ("09:30", "14:30", 0, "Lunch prep"),
    "D": ("15:30", "22:00", 30, "Dinner & clean"),
    "S": ("09:00", "16:30", 30, "Roast prep"),
    "K": ("11:00", "15:00", 0, "Kitchen cover"),
    "T": ("13:30", "22:00", 30, "Grill service"),
    "Q": ("17:00", "22:00", 0, "Quiz night"),
    "A": ("13:30", "20:00", 30, "Private lunch"),
    "M": ("16:00", "23:30", 30, "Live music"),
    "W": ("12:30", "21:00", 30, "Reception"),
    "X": ("15:00", "23:00", 30, "Festive parties"),
    "E": ("10:30", "15:00", 0, "Room set-up"),
}

# Day of the month followed by a shift code. Profiles contain no personal data.
rotas = [
    ("plan", "Bar & floor", 1550, {
        7: "3B 4G 10C 12R 17B 18G 24B 25F 31C",
        8: "1G 7C 9R 14B 15G 21B 28C 29G 31F",
        9: "4B 5F 11C 13R 18B 19C 25B 27R",
        10: "2B 4R 9C 10F 16B 23B 25R 30C 31P",
        11: "1R 6B 7C 13B 15R 20F 21C 27P",
        12: "4P 5C 11P 12B 13R 18C 19P 24B 26F 31P",
    }),
    ("kitchen", "Kitchen", 1475, {
        5: "1D 4K 8T 12L 17S 19L 22D 25K 29T",
        6: "2L 5D 9L 14S 16K 19D 21S 26T 30L",
        7: "3D 7L 10T 12S 17D 21L 24T 28K 31D",
        8: "2S 4K 7T 14D 18L 21T 25L 28D 31K",
        9: "1L 4D 6S 8K 11T 18D 22L 25T",
    }),
    ("events", "Events", 1650, {
        9: "3Q 5W 10Q 12A 17Q 19M 24Q 26E",
        10: "1Q 3A 8Q 10W 17M 22Q 24E 29Q 31M",
        11: "5Q 7M 12Q 14A 19Q 21W 26Q",
        12: "3Q 4X 5A 10E 11X 12M 17X 18X 19A 31M",
    }),
    ("dining", "Front of house", 1520, {
        6: "5U 7V 12H 13U 19U 21V 26H 27U",
        7: "3H 4U 10U 12V 17H 18U 24U 26V 31H",
        8: "1U 2V 7U 14H 15U 21U 23V 29U 31H",
        9: "4H 5U 11U 13V 19U 25H 27V",
        10: "2U 4V 9H 10U 16U 18V 23H 24U 31U",
    }),
    ("cellar", "Cellar", 1610, {
        8: "4N 7I 8J 11N 15J 21I 25N 29J",
        9: "1N 4I 8N 12J 18I 22N 26J 29N",
        10: "2I 3J 6N 13N 16I 17J 23I 27N 31J",
        11: "3N 6I 7J 10N 14J 20I 24N 28J",
        12: "1N 4I 5J 8N 12J 15N 18I 19J 22N 31J",
    }),
]


def minutes(time):
    h, m = map(int, time.split(":"))
    return h * 60 + m


def schedule(month, codes):
    weeks = {}
    for code in codes.split():
        day = datetime.date(2026, month, int(code[:-1]))
        start, finish, pause, duty = shifts[code[-1]]
        paid = minutes(finish) - minutes(start) - pause
        assert paid > 0 and paid % 30 == 0
        monday = day - datetime.timedelta(days=day.weekday())
        weeks.setdefault(monday, []).append((day, start, finish, pause, duty, paid))
    return weeks


def money(minutes_paid, rate):
    return f"£{(minutes_paid * rate + 30) // 60 / 100:,.2f}"


def render(path, title, role, rate, weeks):
    ink = (.055, .23, .19)
    cream = (1, .98, .93)
    brass = (.96, .8, .5)
    with pdf.open() as doc:
        page = doc.new_page(width=595, height=842)

        def box(y, height, colour, inset=0):
            page.draw_rect((inset, y, 595-inset, y+height), color=None, fill=colour)

        def text(x, y, value, size=10, font="helv", color=ink, right=False):
            width = pdf.get_text_length(value, fontname=font, fontsize=size)
            left = x-width if right else x
            assert 25 <= left and left+width <= 570
            page.insert_text((left, y), value, fontsize=size, fontname=font, color=color)

        box(0, 842, cream)
        box(0, 125, ink)
        text(32, 34, "THE COPPER WREN    /    STAFF PLANNING", 11, "hebo", brass)
        text(563, 34, "FICTIONAL DEMO", 11, "hebo", brass, True)
        text(32, 85, title, 33, "tiro", cream)
        text(563, 83, role, 16, "tiro", cream, True)
        text(32, 109, "Proposed rota and wage estimate", 12, "helv", cream)
        for x, heading in zip([34, 110, 211, 345, 465, 559],
                              ["DATE", "SHIFT", "STATION", "BREAK", "PAID HRS", "EST. GROSS"]):
            text(x, 155, heading, 9, "hebo", right=x >= 465)
        y = 168
        total = breaks = 0
        for monday, rows in weeks.items():
            subtotal = sum(row[-1] for row in rows)
            total += subtotal
            box(y, 22, (.88, .9, .82), 28)
            text(34, y+15, "Week of " + monday.strftime("%d %b"), 10, "hebo")
            text(465, y+15, f"{subtotal/60:g}", 10, "hebo", right=True)
            text(559, y+15, money(subtotal, rate), 10, "hebo", right=True)
            y += 24
            for day, start, finish, pause, duty, paid in rows:
                breaks += pause
                values = [day.strftime("%a %d"), start+" - "+finish, duty,
                          f"{pause} min" if pause else "-", f"{paid/60:g}", money(paid, rate)]
                for x, value in zip([34, 110, 211, 345, 465, 559], values):
                    text(x, y+15, value, right=x >= 465)
                y += 24
            y += 5
        assert y <= 605
        text(32, 620, "Weekly totals include only shifts in this month. Breaks are unpaid.", 11)
        box(644, 105, ink)
        text(32, 675, "PLANNED HOURS", 10, "hebo", brass)
        text(563, 675, "ILLUSTRATIVE GROSS PAY", 10, "hebo", brass, True)
        text(32, 705, f"{(total+breaks)/60:g} hrs on rota less {breaks/60:g} hrs of breaks", 12, "helv", cream)
        text(32, 728, f"{total/60:g} paid hours at £{rate/100:.2f} per hour", 12, "hebo", cream)
        text(563, 720, money(total, rate), 26, "tiro", cream, True)
        text(32, 785, "Fictional staffing exercise. No attendance or payment is recorded.", 11, "hebo")
        text(32, 812, "Crystal Powers    /    Public demo", 10)
        doc.set_metadata({"title": f"{title} | {role} | Fictional wage estimate"})
        doc.save(str(path), deflate=True, no_new_id=True)
    return total, breaks


if __name__ == "__main__":
    data = []
    for key, role, rate, months in rotas:
        plans = []
        for month, codes in sorted(months.items(), reverse=True):
            title = calendar.month_name[month] + " 2026"
            filename = f"sample-{key}-2026-{month:02}.pdf"
            weeks = schedule(month, codes)
            total, breaks = render(Path("frontend/public/demo/staff-portal") / filename,
                                   title, role, rate, weeks)
            plans.append(dict(month=title, shifts=len(codes.split()), hours=total/60,
                              breakHours=breaks/60, file=filename))
        data.append(dict(role=role, ratePence=rate, plans=plans))
    Path("frontend/src/routes/staffPlans.json").write_text(json.dumps(data, indent=2)+"\n")
