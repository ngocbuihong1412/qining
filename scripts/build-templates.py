"""Tạo file Excel mẫu cho từng ngôn ngữ, từ các khoá excel.* trong locales/.

Chạy lại sau khi sửa các khoá đó hoặc thêm ngôn ngữ:
    pip install openpyxl
    python3 scripts/build-templates.py
"""
import json
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parent.parent
OPTIONS = "ABCDEFGH"
HEADER_ROW = 4
LAST_ROW = HEADER_ROW + 100  # mỗi bộ tối đa 100 câu hỏi

# Mỗi ngôn ngữ có hai bộ câu hỏi ví dụ: (tên sheet, tên bộ, mô tả, các câu).
# Một câu là (hình thức, câu hỏi, các đáp án, đáp án đúng, đáp án gợi ý).
SAMPLES = {
    "en": [
        ("Quiz 1", "Weekly meeting warm-up", "Replace these examples with your own questions", [
            ("single", "What is the capital of Viet Nam?", ["Hue", "Ha Noi", "Da Nang"], "B", ""),
            ("multiple", "Which numbers are even?", ["2", "3", "4", "5"], "A, C", ""),
            ("single", "How are you feeling today? (survey, no correct answer)", ["Great", "Fine", "Tired"], "", ""),
            ("open", "What do you expect from this meeting?", [], "", "Any answer is welcome"),
        ]),
        ("Quiz 2", "Lesson review", "Each sheet becomes one quiz", [
            ("single", "Which planet is closest to the Sun?", ["Venus", "Mercury", "Mars"], "B", ""),
        ]),
    ],
    "vi": [
        ("Bộ 1", "Khởi động họp tuần", "Thay các ví dụ này bằng câu hỏi của bạn", [
            ("single", "Thủ đô của Việt Nam?", ["Huế", "Hà Nội", "Đà Nẵng"], "B", ""),
            ("multiple", "Số nào là số chẵn?", ["2", "3", "4", "5"], "A, C", ""),
            ("single", "Hôm nay bạn thấy thế nào? (khảo sát, không có đáp án đúng)", ["Rất tốt", "Bình thường", "Mệt"], "", ""),
            ("open", "Bạn mong đợi gì ở buổi họp này?", [], "", "Câu trả lời nào cũng được"),
        ]),
        ("Bộ 2", "Ôn bài", "Mỗi sheet là một bộ câu hỏi", [
            ("single", "Hành tinh nào gần Mặt Trời nhất?", ["Sao Kim", "Sao Thuỷ", "Sao Hoả"], "B", ""),
        ]),
    ],
    "fr": [
        ("Quiz 1", "Échauffement de la réunion", "Remplacez ces exemples par vos questions", [
            ("single", "Quelle est la capitale du Viêt Nam ?", ["Hué", "Hanoï", "Da Nang"], "B", ""),
            ("multiple", "Quels nombres sont pairs ?", ["2", "3", "4", "5"], "A, C", ""),
            ("single", "Comment allez-vous ? (sondage, sans bonne réponse)", ["Très bien", "Bien", "Fatigué"], "", ""),
            ("open", "Qu’attendez-vous de cette réunion ?", [], "", "Toutes les réponses sont bienvenues"),
        ]),
        ("Quiz 2", "Révision du cours", "Chaque feuille devient un quiz", [
            ("single", "Quelle planète est la plus proche du Soleil ?", ["Vénus", "Mercure", "Mars"], "B", ""),
        ]),
    ],
    "ja": [
        ("クイズ1", "週次ミーティングのウォームアップ", "この例を自分の問題に置き換えてください", [
            ("single", "ベトナムの首都はどこですか？", ["フエ", "ハノイ", "ダナン"], "B", ""),
            ("multiple", "偶数はどれですか？", ["2", "3", "4", "5"], "A, C", ""),
            ("single", "今日の調子はどうですか？（アンケート、正解なし）", ["とても良い", "普通", "疲れている"], "", ""),
            ("open", "この会議に期待することは何ですか？", [], "", "どんな回答でもかまいません"),
        ]),
        ("クイズ2", "授業の復習", "1シートが1つのクイズになります", [
            ("single", "太陽に最も近い惑星はどれですか？", ["金星", "水星", "火星"], "B", ""),
        ]),
    ],
    "zh": [
        ("题库1", "周会热身", "请把这些示例换成您的题目", [
            ("single", "越南的首都是哪里？", ["顺化", "河内", "岘港"], "B", ""),
            ("multiple", "哪些是偶数？", ["2", "3", "4", "5"], "A, C", ""),
            ("single", "您今天感觉怎么样？（调查题，没有正确答案）", ["很好", "一般", "累"], "", ""),
            ("open", "您对这次会议有什么期待？", [], "", "任何答案都可以"),
        ]),
        ("题库2", "课堂复习", "每个工作表是一个题库", [
            ("single", "离太阳最近的行星是哪颗？", ["金星", "水星", "火星"], "B", ""),
        ]),
    ],
    "ar": [
        ("اختبار 1", "تمهيد الاجتماع الأسبوعي", "استبدل هذه الأمثلة بأسئلتك", [
            ("single", "ما عاصمة فيتنام؟", ["هوي", "هانوي", "دا نانغ"], "B", ""),
            ("multiple", "ما الأعداد الزوجية؟", ["2", "3", "4", "5"], "A, C", ""),
            ("single", "كيف حالك اليوم؟ (استطلاع بلا إجابة صحيحة)", ["ممتاز", "جيد", "متعب"], "", ""),
            ("open", "ماذا تتوقع من هذا الاجتماع؟", [], "", "كل الإجابات مرحب بها"),
        ]),
        ("اختبار 2", "مراجعة الدرس", "كل ورقة عمل تصبح اختبارًا", [
            ("single", "ما أقرب كوكب إلى الشمس؟", ["الزهرة", "عطارد", "المريخ"], "B", ""),
        ]),
    ],
}

# Lời nhắc hiện khi chọn một ô trong cột: (hình thức, đáp án đúng, đáp án gợi ý).
HINTS = {
    "en": ("Choose a type from the list.", "Letters of the correct options, for example B or A, C. Leave empty for a survey.", "Only for open questions. Optional."),
    "vi": ("Chọn một hình thức trong danh sách.", "Chữ cái của đáp án đúng, ví dụ B hoặc A, C. Để trống nếu là câu khảo sát.", "Chỉ dùng cho câu hỏi mở. Không bắt buộc."),
    "fr": ("Choisissez un type dans la liste.", "Lettres des bonnes réponses, par exemple B ou A, C. Laissez vide pour un sondage.", "Seulement pour les questions ouvertes. Facultatif."),
    "ja": ("一覧から形式を選んでください。", "正解の選択肢の文字（例：B または A, C）。アンケートの場合は空欄にします。", "自由記述の問題だけで使います。任意です。"),
    "zh": ("请从列表中选择题型。", "正确选项的字母，例如 B 或 A, C。调查题请留空。", "仅用于开放题，选填。"),
    "ar": ("اختر نوعًا من القائمة.", "أحرف الخيارات الصحيحة، مثل B أو A, C. اتركها فارغة للاستطلاع.", "للأسئلة المفتوحة فقط. اختياري."),
}

LABEL = Font(bold=True, color="102A4C")
HEADER = Font(bold=True, color="FFFFFF")
HEADER_FILL = PatternFill("solid", fgColor="1F5C9E")
LABEL_FILL = PatternFill("solid", fgColor="DCEBFB")
LINE = Border(*[Side(style="thin", color="CFDDED")] * 4)


def build(lang: str) -> None:
    text = json.loads((ROOT / "locales" / f"{lang}.json").read_text(encoding="utf-8"))
    label = lambda key, **params: text[f"excel.{key}"].format(**params)
    headers = [label("type"), label("question"), *[label("option", id=o) for o in OPTIONS], label("correct"), label("sample")]
    correct_col, sample_col = len(headers) - 1, len(headers)
    types = {t: label(f"type_{t}") for t in ("single", "multiple", "open")}

    book = Workbook()
    book.remove(book.active)
    for sheet_name, title, description, questions in SAMPLES[lang]:
        sheet = book.create_sheet(sheet_name)
        sheet.sheet_view.rightToLeft = lang == "ar"
        sheet.sheet_view.showGridLines = False
        for row, (name, value) in enumerate([(label("title"), title), (label("description"), description)], 1):
            sheet.cell(row, 1, name).font = LABEL
            sheet.cell(row, 1).fill = LABEL_FILL
            sheet.merge_cells(start_row=row, start_column=2, end_row=row, end_column=6)
            sheet.cell(row, 2, value).number_format = "@"
        for col, name in enumerate(headers, 1):
            cell = sheet.cell(HEADER_ROW, col, name)
            cell.font, cell.fill, cell.border = HEADER, HEADER_FILL, LINE
            cell.alignment = Alignment(vertical="center", wrap_text=True)
        # Định dạng Text để Excel không tự đổi "1/2" thành ngày hay "50%" thành 0,5.
        for row in range(HEADER_ROW + 1, LAST_ROW + 1):
            for col in range(1, len(headers) + 1):
                cell = sheet.cell(row, col)
                cell.number_format, cell.border = "@", LINE
                cell.alignment = Alignment(vertical="top", wrap_text=True)
        for row, (kind, question, options, correct, sample) in enumerate(questions, HEADER_ROW + 1):
            sheet.cell(row, 1, types[kind])
            sheet.cell(row, 2, question)
            for col, option in enumerate(options, 3):
                sheet.cell(row, col, option)
            sheet.cell(row, correct_col, correct or None)
            sheet.cell(row, sample_col, sample or None)

        # Danh sách chọn ghi thẳng trong ô: Excel tách mục bằng dấu phẩy và chỉ nhận tối đa 255 ký tự.
        # Không dùng vùng ô ở sheet phụ được, vì khi nhập mỗi sheet là một bộ câu hỏi.
        if any(c in label for label in types.values() for c in ',"') or len(",".join(types.values())) > 255:
            raise SystemExit(f"locales/{lang}.json: question type labels must not contain commas or quotes, max 255 characters in total")
        for col, hint in zip((1, correct_col, sample_col), HINTS[lang]):
            choices = {"type": "list", "formula1": '"' + ",".join(types.values()) + '"'} if col == 1 else {}
            # showErrorMessage: Excel chặn ngay khi gõ hình thức không có trong danh sách.
            rule = DataValidation(allow_blank=True, showErrorMessage=col == 1, **choices)
            rule.promptTitle, rule.prompt, rule.showInputMessage = headers[col - 1][:32], hint, True
            letter = get_column_letter(col)
            rule.add(f"{letter}{HEADER_ROW + 1}:{letter}{LAST_ROW}")
            sheet.add_data_validation(rule)
        for col in range(1, len(headers) + 1):
            sheet.column_dimensions[get_column_letter(col)].width = {1: 20, 2: 48, correct_col: 18, sample_col: 32}.get(col, 18)
        sheet.row_dimensions[HEADER_ROW].height = 24
        sheet.freeze_panes = sheet.cell(HEADER_ROW + 1, 3)

    target = ROOT / "public" / "templates" / f"qining-template-{lang}.xlsx"
    target.parent.mkdir(exist_ok=True)
    book.save(target)
    print(target.relative_to(ROOT))


for code in SAMPLES:
    build(code)
