# Importing from Excel

Prepare questions in Excel, then create several quizzes at once.

## Steps

1. On the **Quizzes** page, choose **Import Excel**.
2. Download the template. It is in the language you use in the app.
3. Replace the examples with your questions, and save the file as `.xlsx`.
4. Select **Choose Excel file**, pick your file, then select **Import**.

> Importing always creates new quizzes. It never changes or replaces the ones you already have, even when the titles are the same. Importing the same file twice creates two copies.

## How the file is laid out

**Each sheet is one quiz.** Copy a sheet to add another quiz, and delete the example sheets you do not need. Empty sheets are skipped.

| Place in the sheet | Content |
| --- | --- |
| Row 1 | Quiz title. If it is empty, the name of the sheet is used |
| Row 2 | Description, optional |
| Row 4 | Column headers. Keep this row |
| Row 5 onwards | One question per row |

### Columns

| Column | Content |
| --- | --- |
| Type | Single choice, Multiple choice or Open question. Choose from the list |
| Question | The question text |
| Option A to Option H | The options. Leave the ones you do not need empty |
| Correct | Letters of the correct options, for example `B` or `A, C`. Leave empty for a survey |
| Sample answer | Only for open questions, optional |

If the type is empty, Qining works it out: no options means an open question, several correct letters mean multiple choice, anything else is single choice.

A file made from the template of one language can be imported by a host who uses another language.

## If the file has errors

Nothing is created until the whole file is correct. The app lists each error with the sheet and row number. Fix them in Excel, save, and choose the file again.

### A cell is formatted as a date or number

Excel turns text such as `1/2` into a date and `50%` into `0.5`. The cells of the template are formatted as Text to prevent this. If you paste from another file, paste values only, or set the cells to Text and type them again.

## Limits

A file can be up to 2 MB, with up to 50 sheets. The [limits for quizzes](quizzes.md#limits) also apply.
