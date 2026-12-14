import os
import textwrap
import time
from pathlib import Path
from typing import Any, Dict, List, Optional
from PIL import Image, ImageDraw, ImageFont

from backend.app.db.database import get_session_dir


def _load_font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except Exception:
                pass
    return ImageFont.load_default()


class EducationalDiagramService:
    """
    Generates original, high-resolution (1280x800) labelled educational diagrams
    using clean light-enterprise typography (Slate, Blue, Teal) whenever a slide
    needs a conceptual architecture, process flow, formula, or comparison diagram.
    """

    @staticmethod
    def _wrap(text: str, width: int = 26) -> str:
        return "\n".join(textwrap.wrap(str(text or "").strip(), width=width)[:3])

    @classmethod
    def render_concept_diagram_asset(
        cls,
        session_id: str,
        title: str,
        nodes: List[str],
        subtitle: str = "Conceptual Architecture",
        diagram_kind: str = "flow",  # "flow" | "hub" | "formula" | "comparison"
    ) -> Dict[str, Any]:
        session_dir = get_session_dir(session_id)
        exports_dir = session_dir / "exports"
        exports_dir.mkdir(parents=True, exist_ok=True)

        w, h = 1280, 800
        img = Image.new("RGB", (w, h), (248, 250, 252))  # #F8FAFC light enterprise surface
        draw = ImageDraw.Draw(img)

        f_kicker = _load_font(20, bold=True)
        f_title = _load_font(38, bold=True)
        f_sub = _load_font(22, bold=False)
        f_node_title = _load_font(24, bold=True)
        f_node_body = _load_font(18, bold=False)

        # Subtle structural grid dots for clarity
        for gx in range(60, w - 40, 60):
            for gy in range(140, h - 40, 60):
                draw.ellipse([gx - 1, gy - 1, gx + 1, gy + 1], fill=(203, 213, 225))

        # Top accent stripe & header
        draw.rectangle([0, 0, w, 10], fill=(2, 132, 199))  # Sapphire blue
        draw.text((56, 36), "LEARNLENS AI  •  ORIGINAL CONCEPT DIAGRAM", fill=(13, 148, 136), font=f_kicker)
        draw.text((56, 68), cls._wrap(title, 44).split("\n")[0], fill=(15, 23, 42), font=f_title)
        draw.text((56, 118), cls._wrap(subtitle, 72).split("\n")[0], fill=(71, 85, 105), font=f_sub)
        draw.line([(56, 158), (w - 56, 158)], fill=(226, 232, 240), width=2)

        clean_nodes = [str(n).strip() for n in (nodes or []) if str(n).strip()][:5]
        if not clean_nodes:
            clean_nodes = ["Input Context", "Core Processing", "Key Output"]

        if diagram_kind == "hub":
            # Central concept hub with connected radial nodes
            cx, cy = w // 2, 470
            draw.rounded_rectangle([cx - 170, cy - 85, cx + 170, cy + 85], radius=22, fill=(15, 23, 42), outline=(2, 132, 199), width=4)
            draw.multiline_text((cx - 140, cy - 35), cls._wrap(title, 20), fill=(248, 250, 252), font=f_node_title)

            positions = [
                (170, 260),
                (1110, 260),
                (170, 660),
                (1110, 660),
                (w // 2, 225),
            ]
            for idx, node_lbl in enumerate(clean_nodes[:4]):
                nx, ny = positions[idx]
                draw.line([(cx, cy), (nx, ny)], fill=(56, 189, 248), width=4)
                draw.rounded_rectangle([nx - 140, ny - 60, nx + 140, ny + 60], radius=18, fill=(255, 255, 255), outline=(13, 148, 136), width=3)
                draw.text((nx - 115, ny - 42), f"NODE 0{idx+1}", fill=(2, 132, 199), font=_load_font(15, bold=True))
                draw.multiline_text((nx - 115, ny - 16), cls._wrap(node_lbl, 20), fill=(15, 23, 42), font=f_node_body)
        elif diagram_kind == "comparison":
            # Side-by-side comparison cards
            draw.rounded_rectangle([70, 200, 595, 720], radius=20, fill=(255, 255, 255), outline=(2, 132, 199), width=3)
            draw.rectangle([70, 200, 595, 265], fill=(2, 132, 199))
            draw.text((96, 218), cls._wrap(clean_nodes[0], 28), fill=(255, 255, 255), font=f_node_title)

            right_title = clean_nodes[1] if len(clean_nodes) > 1 else "Contrasted Approach"
            draw.rounded_rectangle([685, 200, 1210, 720], radius=20, fill=(255, 255, 255), outline=(13, 148, 136), width=3)
            draw.rectangle([685, 200, 1210, 265], fill=(13, 148, 136))
            draw.text((710, 218), cls._wrap(right_title, 28), fill=(255, 255, 255), font=f_node_title)

            draw.ellipse([605, 425, 675, 495], fill=(15, 23, 42))
            draw.text((623, 444), "VS", fill=(255, 255, 255), font=f_node_title)

            for row_i in range(3):
                y_pos = 305 + row_i * 125
                left_txt = clean_nodes[row_i % len(clean_nodes)]
                right_txt = clean_nodes[(row_i + 1) % len(clean_nodes)]
                draw.rounded_rectangle([95, y_pos, 570, y_pos + 95], radius=12, fill=(241, 245, 249))
                draw.multiline_text((112, y_pos + 18), f"• {cls._wrap(left_txt, 34)}", fill=(30, 41, 59), font=f_node_body)
                draw.rounded_rectangle([710, y_pos, 1185, y_pos + 95], radius=12, fill=(240, 253, 250))
                draw.multiline_text((728, y_pos + 18), f"• {cls._wrap(right_txt, 34)}", fill=(30, 41, 59), font=f_node_body)
        else:
            # Horizontal Architectural Flow / Process Stages
            count = min(4, len(clean_nodes))
            margin_x = 64
            gap = 46
            box_w = (w - 2 * margin_x - (count - 1) * gap) // max(1, count)
            box_top, box_bottom = 290, 570
            accents = [(2, 132, 199), (13, 148, 136), (37, 99, 235), (217, 119, 6)]

            for i in range(count):
                x0 = margin_x + i * (box_w + gap)
                x1 = x0 + box_w
                col = accents[i % len(accents)]
                draw.rounded_rectangle([x0, box_top, x1, box_bottom], radius=20, fill=(255, 255, 255), outline=col, width=3)
                draw.rectangle([x0, box_top, x1, box_top + 48], fill=col)
                draw.text((x0 + 18, box_top + 12), f"STAGE 0{i+1}", fill=(255, 255, 255), font=f_kicker)
                draw.multiline_text((x0 + 18, box_top + 78), cls._wrap(clean_nodes[i], 18), fill=(15, 23, 42), font=f_node_title)

                # Connecting arrow to next node
                if i < count - 1:
                    ay = (box_top + box_bottom) // 2
                    ax0 = x1 + 4
                    ax1 = x1 + gap - 6
                    draw.line([(ax0, ay), (ax1, ay)], fill=(100, 116, 139), width=4)
                    draw.polygon([(ax1, ay), (ax1 - 12, ay - 9), (ax1 - 12, ay + 9)], fill=(100, 116, 139))

            # Bottom synthesis ribbon
            draw.rounded_rectangle([64, 635, w - 64, 735], radius=16, fill=(255, 255, 255), outline=(203, 213, 225), width=2)
            draw.text((88, 655), "SYSTEM FLOW SUMMARY:", fill=(2, 132, 199), font=f_kicker)
            flow_chain = "  ->  ".join(clean_nodes[:count])
            draw.text((88, 688), cls._wrap(flow_chain, 85).split("\n")[0], fill=(30, 41, 59), font=f_sub)

        safe_slug = "".join(c for c in title.replace(" ", "_") if c.isalnum() or c in ("_", "-"))[:22] or "Diagram"
        filename = f"LearnLens_Diagram_{safe_slug}_{int(time.time() * 1000) % 100000}.png"
        out_path = exports_dir / filename
        img.save(str(out_path), "PNG", optimize=True)

        return {
            "filename": filename,
            "file_path": str(out_path),
            "download_url": f"/api/exports/{session_id}/{filename}",
        }


diagram_service = EducationalDiagramService()
