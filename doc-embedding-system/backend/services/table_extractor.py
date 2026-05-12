import pdfplumber
import re
import logging

logger = logging.getLogger(__name__)


def _clean_cell(text):
    if not text:
        return ""
    return re.sub(r"\s+", " ", text).strip()


def _is_spec_table(rows):
    """Accept only 2-column tables with 2–60 rows and ≥50% fill."""
    if not rows or len(rows) < 2 or len(rows) > 60:
        return False
    col_counts = [len(r) for r in rows if r]
    if not col_counts:
        return False
    modal_cols = max(set(col_counts), key=col_counts.count)
    if modal_cols != 2:
        return False
    total = sum(len(r) for r in rows)
    filled = sum(1 for r in rows for c in r if _clean_cell(c or ""))
    return total > 0 and filled / total >= 0.5


def extract_tables_from_pdf(pdf_path):
    """
    Returns {"rows": [{label, value}, ...], "error": None|str}
    Extracts ALL 2-column spec table rows from all pages of the PDF.
    On any failure, returns {"rows": [], "error": "..."}.
    """
    result = {"rows": [], "error": None}
    try:
        with pdfplumber.open(pdf_path) as pdf:
            for page_idx, page in enumerate(pdf.pages):
                try:
                    tables = page.extract_tables()
                    if not tables:
                        continue
                    for table in tables:
                        if not _is_spec_table(table):
                            continue
                        for row in table:
                            if len(row) < 2:
                                continue
                            label = _clean_cell(row[0] or "")
                            value = _clean_cell(row[1] or "")
                            if not label or not value:
                                continue
                            if re.match(r"^\d+\.?\d*$", label):
                                continue  # skip numeric-only labels
                            result["rows"].append({"label": label, "value": value})
                except Exception as e:
                    logger.warning("[TABLE_EXTRACTOR] Page %d error: %s", page_idx + 1, e)
                    continue
    except Exception as e:
        logger.error("[TABLE_EXTRACTOR] Failed for %s: %s", pdf_path, e)
        result["error"] = str(e)
    return result
