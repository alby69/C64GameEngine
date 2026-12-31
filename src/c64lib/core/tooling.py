"""Tooling statico interno: auto-formatter, linter peephole e profiler cicli 6502."""

from typing import Any, Dict, List, Tuple

from .cpu6502 import Instruction
from .ir import CodeBlock, ProgramBuilder
from .types import AddressingMode


class AssemblyAutoFormatter:
    """Allinea etichette a colonna 0, istruzioni a colonna 12 e commenti in modo uniforme."""

    @classmethod
    def format_line(cls, line: str) -> str:
        sline = line.strip()
        if not sline or sline.startswith(";") or sline.startswith("//"):
            return line
        if ":" in sline and not sline.startswith("!") and not sline.startswith("."):
            lbl, rest = sline.split(":", 1)
            lbl = lbl.strip() + ":"
            rest = rest.strip()
            return f"{lbl:<12}" if not rest else f"{lbl:<12} {rest}"
        return f"            {sline}"

    @classmethod
    def format_source(cls, asm_text: str) -> str:
        return "\n".join(cls.format_line(line) for line in asm_text.splitlines())


class AssemblyLinterOptimizer:
    """Analizzatore statico ed ottimizzatore peephole completo (5 regole) per MOS 6502."""

    FLAG_OPS = {"CLC", "SEC", "CLD", "SED", "CLI", "SEI"}
    NOOP_PATTERNS = {
        ("ADC", "#$00"),
        ("SBC", "#$00"),
        ("ORA", "#$00"),
        ("EOR", "#$00"),
        ("AND", "#$FF"),
    }
    TERMINATORS = {"JMP", "RTS", "RTI"}

    @staticmethod
    def _split_inst(sline: str) -> Tuple[str, str]:
        parts = sline.split(";", 1)[0].strip().split(None, 1)
        if not parts:
            return "", ""
        op = parts[0].upper()
        arg = parts[1].strip().upper() if len(parts) > 1 else ""
        return op, arg

    @staticmethod
    def _is_label(sline: str) -> bool:
        return (
            ":" in sline
            and not sline.startswith(";")
            and not sline.startswith("//")
            and not sline.startswith(".")
            and not sline.startswith("!")
        )

    @classmethod
    def analyze_and_optimize(
        cls, asm_lines: List[str], optimize: bool = True
    ) -> Tuple[List[str], Dict[str, Any]]:
        warnings: List[str] = []
        stats: Dict[str, Any] = {
            "redundant_loads": 0,
            "store_to_load": 0,
            "redundant_flags": 0,
            "noop_math": 0,
            "unreachable_code": 0,
            "total_eliminated": 0,
            "warnings": warnings,
        }
        out_lines: List[str] = []
        i = 0
        n = len(asm_lines)
        unreachable = False

        while i < n:
            line = asm_lines[i]
            sline = line.strip()

            if not sline or sline.startswith(";") or sline.startswith("//"):
                out_lines.append(line)
                i += 1
                continue

            if cls._is_label(sline):
                unreachable = False
                out_lines.append(line)
                i += 1
                continue

            if sline.startswith(".") or sline.startswith("!"):
                unreachable = False
                out_lines.append(line)
                i += 1
                continue

            op, arg = cls._split_inst(sline)

            # 1) Codice irraggiungibile dopo JMP / RTS / RTI fino alla prossima etichetta
            if unreachable:
                stats["unreachable_code"] += 1
                warnings.append(f"Codice irraggiungibile alla riga {i + 1}: {sline}")
                if optimize:
                    stats["total_eliminated"] += 1
                    i += 1
                    continue

            # 2) Operazioni no-op aritmetiche/logiche (ADC #$00, AND #$FF, ecc.)
            if (op, arg) in cls.NOOP_PATTERNS:
                stats["noop_math"] += 1
                warnings.append(f"Istruzione no-op alla riga {i + 1}: {sline}")
                if optimize:
                    stats["total_eliminated"] += 1
                    i += 1
                    continue

            # 3) Caricamento LDA ridondante (due LDA consecutivi)
            if op == "LDA" and i + 1 < n:
                next_op, _ = cls._split_inst(asm_lines[i + 1].strip())
                if next_op == "LDA":
                    stats["redundant_loads"] += 1
                    warnings.append(f"Caricamento LDA ridondante alla riga {i + 1}")
                    if optimize:
                        stats["total_eliminated"] += 1
                        i += 1
                        continue

            # 4) Store-to-load ridondante (STA addr subito seguito da LDA addr)
            if op == "STA" and i + 1 < n:
                next_op, next_arg = cls._split_inst(asm_lines[i + 1].strip())
                if next_op == "LDA" and next_arg == arg and arg:
                    stats["store_to_load"] += 1
                    warnings.append(f"Store-to-load ridondante alla riga {i + 2}: LDA {arg}")
                    if optimize:
                        out_lines.append(line)
                        stats["total_eliminated"] += 1
                        i += 2
                        continue

            # 5) Flag ridondanti consecutivi (CLC/CLC, SEC/SEC, SEI/SEI, ecc.)
            if op in cls.FLAG_OPS and i + 1 < n:
                next_op, _ = cls._split_inst(asm_lines[i + 1].strip())
                if next_op == op:
                    stats["redundant_flags"] += 1
                    warnings.append(f"Flag ridondante alla riga {i + 2}: {op}")
                    if optimize:
                        out_lines.append(line)
                        stats["total_eliminated"] += 1
                        i += 2
                        continue

            out_lines.append(line)
            if op in cls.TERMINATORS:
                unreachable = True
            i += 1

        return out_lines, stats

    @classmethod
    def format_lint_report(cls, stats: Dict[str, Any]) -> str:
        return (
            f"--- Report Linter c64lib ---\n"
            f"  Istruzioni eliminate: {stats.get('total_eliminated', 0)}\n"
            f"  LDA ridondanti:       {stats.get('redundant_loads', 0)}\n"
            f"  Store-to-load:        {stats.get('store_to_load', 0)}\n"
            f"  Flag ridondanti:      {stats.get('redundant_flags', 0)}\n"
            f"  No-op matematici:     {stats.get('noop_math', 0)}\n"
            f"  Codice irraggiung.:   {stats.get('unreachable_code', 0)}\n"
            f"  Avvisi totali:        {len(stats.get('warnings', []))}"
        )


_ALU_MODE_CYCLES: Dict[AddressingMode, int] = {
    AddressingMode.IMMEDIATE: 2,
    AddressingMode.ZERO_PAGE: 3,
    AddressingMode.ZERO_PAGE_X: 4,
    AddressingMode.ABSOLUTE: 4,
    AddressingMode.ABSOLUTE_X: 4,
    AddressingMode.ABSOLUTE_Y: 4,
    AddressingMode.INDIRECT_X: 6,
    AddressingMode.INDIRECT_Y: 5,
}


class CPU6502CycleProfiler:
    """Stima cicli CPU accurati per modalità di indirizzamento PAL (0.985248 MHz)."""

    CYCLES_MAP = {
        "LDA": 2, "STA": 4, "LDX": 2, "STX": 4, "LDY": 2, "STY": 4,
        "INC": 5, "DEC": 5, "ADC": 2, "SBC": 2, "CLC": 2, "SEC": 2,
        "CLD": 2, "SED": 2, "SEI": 2, "CLI": 2, "JSR": 6, "RTS": 6,
        "RTI": 6, "JMP": 3, "BEQ": 3, "BNE": 3, "BCC": 3, "BCS": 3,
        "BMI": 3, "BPL": 3, "BVC": 3, "BVS": 3, "CMP": 2, "CPX": 2,
        "CPY": 2, "AND": 2, "ORA": 2, "EOR": 2, "LSR": 2, "ASL": 2,
        "ROL": 2, "ROR": 2, "INX": 2, "INY": 2, "DEX": 2, "DEY": 2,
        "TAX": 2, "TAY": 2, "TXA": 2, "TYA": 2, "PHA": 3, "PLA": 4,
    }

    MODE_CYCLES_MAP: Dict[Tuple[str, AddressingMode], int] = {
        **{(op, m): c for op in ("LDA", "ADC", "SBC", "AND", "ORA", "EOR", "CMP") for m, c in _ALU_MODE_CYCLES.items()},
        ("LDX", AddressingMode.IMMEDIATE): 2, ("LDX", AddressingMode.ZERO_PAGE): 3,
        ("LDX", AddressingMode.ZERO_PAGE_Y): 4, ("LDX", AddressingMode.ABSOLUTE): 4,
        ("LDX", AddressingMode.ABSOLUTE_Y): 4,
        ("LDY", AddressingMode.IMMEDIATE): 2, ("LDY", AddressingMode.ZERO_PAGE): 3,
        ("LDY", AddressingMode.ZERO_PAGE_X): 4, ("LDY", AddressingMode.ABSOLUTE): 4,
        ("LDY", AddressingMode.ABSOLUTE_X): 4,
        ("CPX", AddressingMode.IMMEDIATE): 2, ("CPX", AddressingMode.ZERO_PAGE): 3, ("CPX", AddressingMode.ABSOLUTE): 4,
        ("CPY", AddressingMode.IMMEDIATE): 2, ("CPY", AddressingMode.ZERO_PAGE): 3, ("CPY", AddressingMode.ABSOLUTE): 4,
        # Stores
        ("STA", AddressingMode.ZERO_PAGE): 3, ("STA", AddressingMode.ZERO_PAGE_X): 4,
        ("STA", AddressingMode.ABSOLUTE): 4, ("STA", AddressingMode.ABSOLUTE_X): 5,
        ("STA", AddressingMode.ABSOLUTE_Y): 5, ("STA", AddressingMode.INDIRECT_X): 6,
        ("STA", AddressingMode.INDIRECT_Y): 6,
        ("STX", AddressingMode.ZERO_PAGE): 3, ("STX", AddressingMode.ZERO_PAGE_Y): 4, ("STX", AddressingMode.ABSOLUTE): 4,
        ("STY", AddressingMode.ZERO_PAGE): 3, ("STY", AddressingMode.ZERO_PAGE_X): 4, ("STY", AddressingMode.ABSOLUTE): 4,
        # Read-Modify-Write
        **{
            (op, m): c
            for op in ("INC", "DEC")
            for m, c in (
                (AddressingMode.ZERO_PAGE, 5),
                (AddressingMode.ZERO_PAGE_X, 6),
                (AddressingMode.ABSOLUTE, 6),
                (AddressingMode.ABSOLUTE_X, 7),
            )
        },
        **{
            (op, m): c
            for op in ("ASL", "LSR", "ROL", "ROR")
            for m, c in (
                (AddressingMode.ACCUMULATOR, 2),
                (AddressingMode.ZERO_PAGE, 5),
                (AddressingMode.ZERO_PAGE_X, 6),
                (AddressingMode.ABSOLUTE, 6),
                (AddressingMode.ABSOLUTE_X, 7),
            )
        },
        # Jumps / Calls
        ("JMP", AddressingMode.ABSOLUTE): 3,
        ("JMP", AddressingMode.INDIRECT): 5,
        ("JSR", AddressingMode.ABSOLUTE): 6,
        ("RTS", AddressingMode.IMPLIED): 6,
        ("RTI", AddressingMode.IMPLIED): 6,
    }

    @classmethod
    def get_instruction_cycles(cls, inst: Instruction) -> int:
        key = (inst.mnemonic, inst.mode)
        if key in cls.MODE_CYCLES_MAP:
            return cls.MODE_CYCLES_MAP[key]
        return cls.CYCLES_MAP.get(inst.mnemonic, 2)

    @classmethod
    def profile_block(cls, block: CodeBlock) -> Dict[str, Any]:
        cycles = 0
        count = 0
        for elem in block.elements:
            if isinstance(elem, Instruction):
                count += 1
                cycles += cls.get_instruction_cycles(elem)
        us = cycles / 0.985248
        lines = cycles / 63.0
        pct = (cycles / 19656.0) * 100.0
        return {
            "block_name": block.name,
            "instruction_count": count,
            "total_cycles": cycles,
            "execution_time_us": round(us, 2),
            "raster_lines": round(lines, 2),
            "frame_percent": round(pct, 2),
        }

    @classmethod
    def profile_program(cls, builder: ProgramBuilder) -> Dict[str, Any]:
        main_p = cls.profile_block(builder.main_block)
        sub_ps = [cls.profile_block(sb) for sb in builder.subroutines]
        tot_cycles = main_p["total_cycles"] + sum(sp["total_cycles"] for sp in sub_ps)
        tot_inst = main_p["instruction_count"] + sum(sp["instruction_count"] for sp in sub_ps)
        tot_us = tot_cycles / 0.985248
        return {
            "total_instructions": tot_inst,
            "total_cycles": tot_cycles,
            "total_time_us": round(tot_us, 2),
            "total_time_ms": round(tot_us / 1000.0, 4),
            "total_raster_lines": round(tot_cycles / 63.0, 2),
            "total_frame_percent": round((tot_cycles / 19656.0) * 100.0, 2),
            "main_profile": main_p,
            "subroutine_profiles": sub_ps,
        }

    @classmethod
    def format_profile_report(cls, program_profile: Dict[str, Any]) -> str:
        lines = [
            "=== COMMODORE 64 6502 CPU CYCLE PROFILER REPORT ===",
            f"  Istruzioni totali:       {program_profile['total_instructions']}",
            f"  Cicli stimati:           {program_profile['total_cycles']} cicli",
            f"  Tempo PAL (0.985 MHz):   {program_profile['total_time_us']} us ({program_profile['total_time_ms']} ms)",
            f"  Linee raster consumate:  {program_profile['total_raster_lines']} / 312",
            f"  Budget frame 50Hz:       {program_profile['total_frame_percent']}% di 19,656 cicli",
            "---------------------------------------------------",
            f"  [Main] {program_profile['main_profile']['total_cycles']} cicli | {program_profile['main_profile']['frame_percent']}% frame",
        ]
        for sub in program_profile["subroutine_profiles"]:
            lines.append(
                f"  [Sub {sub['block_name']}] {sub['total_cycles']} cicli | {sub['frame_percent']}% frame"
            )
        lines.append("===================================================")
        return "\n".join(lines)
