"""Intelligenza artificiale nemici, pool proiettili ($C200) e oggetti collezionabili ($C300)."""

from enum import IntEnum
from typing import Any, Optional

from ..core.cpu6502 import CPU6502
from ..core.ir import ProgramBuilder
from ..core.types import AddressingMode, Word
from ..hardware.memory import MemoryMap
from .sprites import SpriteMultiplexerManager
from .state import BoundedScoreManager, LivesManager


class AIState(IntEnum):
    PATROL = 0
    CHASE = 1
    ATTACK = 2


class EnemyAIManager:
    VIRTUAL_SPRITE_STATE_TABLE = 0xC180

    def __init__(
        self,
        builder: ProgramBuilder,
        multiplexer: SpriteMultiplexerManager,
        chase_threshold: int = 40,
    ) -> None:
        self.builder = builder
        self.multiplexer = multiplexer
        self.chase_threshold = chase_threshold

    def emit_ai_update_routine(self, player_x_reg: Word, player_y_reg: Word) -> None:
        self.builder.add_comment("--- Enemy AI & Behavior States Update (Manhattan |dx|+|dy|) ---")
        loop_label = self.builder.generate_label("lbl_ai_loop")
        chase_label = self.builder.generate_label("lbl_ai_chase")
        patrol_label = self.builder.generate_label("lbl_ai_patrol")
        end_ai_label = self.builder.generate_label("lbl_ai_end")
        cont_ai_label = self.builder.generate_label("lbl_ai_done")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(loop_label)

        # |dx| -> USER_ZP_TMP_AI
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(player_x_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        neg_x = self.builder.generate_label("lbl_neg_x")
        self.builder.emit(CPU6502.emit("BCC", neg_x.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_x)
        self.builder.emit(CPU6502.STA(MemoryMap.USER_ZP_TMP_AI, AddressingMode.ZERO_PAGE))

        # |dy| + |dx| (distanza Manhattan con controllo overflow -> PATROL)
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(player_y_reg, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        neg_y = self.builder.generate_label("lbl_neg_y")
        self.builder.emit(CPU6502.emit("BCC", neg_y.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_y)

        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(MemoryMap.USER_ZP_TMP_AI, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("BCS", patrol_label.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", self.chase_threshold, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", patrol_label.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(chase_label.name))

        # PATROL
        self.builder.add_label(patrol_label)
        self.builder.emit(CPU6502.LDA(AIState.PATROL.value))
        self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_STATE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.JMP(end_ai_label.name))

        # CHASE (su X e Y)
        self.builder.add_label(chase_label)
        self.builder.emit(CPU6502.LDA(AIState.CHASE.value))
        self.builder.emit(CPU6502.STA(Word(self.VIRTUAL_SPRITE_STATE_TABLE), AddressingMode.ABSOLUTE_X))
        for table, player_reg, tag in (
            (SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X, player_x_reg, "x"),
            (SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_Y, player_y_reg, "y"),
        ):
            self.builder.emit(CPU6502.LDA(Word(table), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.emit("CMP", player_reg, AddressingMode.ABSOLUTE))
            chase_dec = self.builder.generate_label(f"lbl_chase_dec_{tag}")
            skip_inc = self.builder.generate_label(f"lbl_skip_chase_{tag}")
            self.builder.emit(CPU6502.emit("BCS", chase_dec.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.CLC())
            self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.STA(Word(table), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.JMP(skip_inc.name))

            self.builder.add_label(chase_dec)
            self.builder.emit(CPU6502.SEC())
            self.builder.emit(CPU6502.SBC(0x01, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.STA(Word(table), AddressingMode.ABSOLUTE_X))
            self.builder.add_label(skip_inc)

        self.builder.add_label(end_ai_label)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.multiplexer.max_sprites, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", cont_ai_label.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(loop_label.name))
        self.builder.add_label(cont_ai_label)


class BulletPoolManager:
    BULLET_ACTIVE_TABLE = 0xC200
    BULLET_X_TABLE = 0xC210
    BULLET_Y_TABLE = 0xC220
    BULLET_DIR_TABLE = 0xC230

    def __init__(self, builder: ProgramBuilder, max_bullets: int = 16) -> None:
        self.builder = builder
        self.max_bullets = max_bullets

    def init_bullet_pool(self) -> None:
        self.builder.add_comment("--- Inizializzazione Bullet Pool ($C200) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_lbl = self.builder.generate_label("lbl_init_bullets")
        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_bullets, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))

    def spawn_bullet(self, x_pos_addr: Word, y_pos_addr: Word, is_enemy: bool = False) -> None:
        self.builder.add_comment(f"--- Spawn Bullet ({'Enemy' if is_enemy else 'Player'}) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        find_lbl = self.builder.generate_label("lbl_find_free_bullet")
        found_lbl = self.builder.generate_label("lbl_bullet_found")
        end_lbl = self.builder.generate_label("lbl_spawn_end")

        self.builder.add_label(find_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("BEQ", found_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_bullets, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", find_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(end_lbl.name))

        self.builder.add_label(found_lbl)
        self.builder.emit(CPU6502.LDA(2 if is_enemy else 1))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(x_pos_addr, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_X_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(y_pos_addr, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.add_label(end_lbl)

    def update_bullets(self) -> None:
        self.builder.add_comment("--- Update Bullet Pool (50Hz) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_lbl = self.builder.generate_label("lbl_update_bullets_loop")
        next_lbl = self.builder.generate_label("lbl_next_bullet")
        chk_enemy_lbl = self.builder.generate_label("lbl_chk_enemy_b")
        despawn_lbl = self.builder.generate_label("lbl_despawn_bullet")

        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("BEQ", next_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("CMP", 0x02, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", chk_enemy_lbl.name, AddressingMode.ABSOLUTE))

        # Player bullet UP
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(0x04, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", 50, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCC", despawn_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(next_lbl.name))

        # Enemy bullet DOWN
        self.builder.add_label(chk_enemy_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x03, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", 240, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", despawn_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(next_lbl.name))

        self.builder.add_label(despawn_lbl)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))

        self.builder.add_label(next_lbl)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_bullets, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))

    def check_bullet_enemy_collisions(
        self,
        multiplexer: SpriteMultiplexerManager,
        score_mgr: BoundedScoreManager,
        sfx_engine: Optional[Any] = None,
    ) -> None:
        """Verifica collisioni tra proiettili giocatore (X) e nemici multiplexer (Y)."""
        self.builder.add_comment("--- Bullet-to-Enemy Collision Check (Score BCD + SFX) ---")
        b_loop = self.builder.generate_label("lbl_bcol_bullet_loop")
        e_loop = self.builder.generate_label("lbl_bcol_enemy_loop")
        next_e = self.builder.generate_label("lbl_bcol_next_enemy")
        next_b = self.builder.generate_label("lbl_bcol_next_bullet")
        done_lbl = self.builder.generate_label("lbl_bcol_done")
        hit_ok = self.builder.generate_label("lbl_bcol_hit")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(b_loop)
        self.builder.emit(CPU6502.LDA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", 0x01, AddressingMode.IMMEDIATE))
        skip_b = self.builder.generate_label("lbl_bcol_skip_b")
        self.builder.emit(CPU6502.emit("BEQ", skip_b.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(next_b.name))
        self.builder.add_label(skip_b)

        self.builder.emit(CPU6502.LDY(0x00))
        self.builder.add_label(e_loop)

        # |ex - bx| < 12
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_X), AddressingMode.ABSOLUTE_Y))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(Word(self.BULLET_X_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        neg_bx = self.builder.generate_label("lbl_bcol_neg_x")
        self.builder.emit(CPU6502.emit("BCC", neg_bx.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_bx)
        self.builder.emit(CPU6502.emit("CMP", 12, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", next_e.name, AddressingMode.ABSOLUTE))

        # |ey - by| < 12
        self.builder.emit(CPU6502.LDA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_Y))
        self.builder.emit(CPU6502.SEC())
        self.builder.emit(CPU6502.SBC(Word(self.BULLET_Y_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
        neg_by = self.builder.generate_label("lbl_bcol_neg_y")
        self.builder.emit(CPU6502.emit("BCC", neg_by.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.CLC())
        self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
        self.builder.add_label(neg_by)
        self.builder.emit(CPU6502.emit("CMP", 12, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCC", hit_ok.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(next_e.name))

        # Impatto confermato: rimuovi proiettile e nemico, +25 BCD, SFX esplosione
        self.builder.add_label(hit_ok)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.BULLET_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.STA(Word(SpriteMultiplexerManager.VIRTUAL_SPRITE_TABLE_Y), AddressingMode.ABSOLUTE_Y))
        score_mgr.add_score_bcd(bcd_value=0x25, screen_offset=34)
        if sfx_engine is not None:
            sfx_engine.trigger_explosion_sfx()
        self.builder.emit(CPU6502.JMP(next_b.name))

        self.builder.add_label(next_e)
        self.builder.emit(CPU6502.emit("INY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPY", multiplexer.max_sprites, AddressingMode.IMMEDIATE))
        e_cont = self.builder.generate_label("lbl_bcol_e_cont")
        self.builder.emit(CPU6502.emit("BEQ", e_cont.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(e_loop.name))
        self.builder.add_label(e_cont)

        self.builder.add_label(next_b)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_bullets, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", done_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(b_loop.name))
        self.builder.add_label(done_lbl)


class ItemType(IntEnum):
    EMPTY = 0
    GEM = 1
    AMMO = 2
    HEALTH = 3


class ItemPickupEngine:
    ITEM_ACTIVE_TABLE = 0xC300
    ITEM_X_TABLE = 0xC310
    ITEM_Y_TABLE = 0xC320
    ITEM_TYPE_TABLE = 0xC330

    def __init__(self, builder: ProgramBuilder, max_items: int = 16) -> None:
        self.builder = builder
        self.max_items = max_items

    def init_item_pool(self) -> None:
        self.builder.add_comment("--- Inizializzazione Item Pickup Pool ($C300) ---")
        self.builder.emit(CPU6502.LDX(0x00))
        loop_lbl = self.builder.generate_label("lbl_init_items")
        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.ITEM_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_items, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BNE", loop_lbl.name, AddressingMode.ABSOLUTE))

    def check_player_item_pickups(
        self,
        player_x_reg: Word,
        player_y_reg: Word,
        score_mgr: BoundedScoreManager,
        lives_mgr: LivesManager,
    ) -> None:
        self.builder.add_comment("--- Check Pickup Objects (GEM -> Score, HEALTH -> +1 Vita) ---")
        loop_lbl = self.builder.generate_label("lbl_item_check_loop")
        next_lbl = self.builder.generate_label("lbl_item_next")
        health_lbl = self.builder.generate_label("lbl_item_health")
        done_lbl = self.builder.generate_label("lbl_item_done")

        self.builder.emit(CPU6502.LDX(0x00))
        self.builder.add_label(loop_lbl)
        self.builder.emit(CPU6502.LDA(Word(self.ITEM_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        active_ok = self.builder.generate_label("lbl_item_active")
        self.builder.emit(CPU6502.emit("BNE", active_ok.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(next_lbl.name))
        self.builder.add_label(active_ok)

        for table, player_reg, tag in (
            (self.ITEM_X_TABLE, player_x_reg, "x"),
            (self.ITEM_Y_TABLE, player_y_reg, "y"),
        ):
            neg_lbl = self.builder.generate_label(f"lbl_item_neg_{tag}")
            in_range = self.builder.generate_label(f"lbl_item_ok_{tag}")
            self.builder.emit(CPU6502.LDA(Word(table), AddressingMode.ABSOLUTE_X))
            self.builder.emit(CPU6502.SEC())
            self.builder.emit(CPU6502.SBC(player_reg, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("CMP", 0x80, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("BCC", neg_lbl.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.emit("EOR", 0xFF, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.CLC())
            self.builder.emit(CPU6502.ADC(0x01, AddressingMode.IMMEDIATE))
            self.builder.add_label(neg_lbl)
            self.builder.emit(CPU6502.emit("CMP", 12, AddressingMode.IMMEDIATE))
            self.builder.emit(CPU6502.emit("BCC", in_range.name, AddressingMode.ABSOLUTE))
            self.builder.emit(CPU6502.JMP(next_lbl.name))
            self.builder.add_label(in_range)

        # Disattiva oggetto raccolto e gestisci tipo
        self.builder.emit(CPU6502.LDA(0x00))
        self.builder.emit(CPU6502.STA(Word(self.ITEM_ACTIVE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.LDA(Word(self.ITEM_TYPE_TABLE), AddressingMode.ABSOLUTE_X))
        self.builder.emit(CPU6502.emit("CMP", ItemType.HEALTH.value, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", health_lbl.name, AddressingMode.ABSOLUTE))

        score_mgr.add_score_bcd(bcd_value=0x50, screen_offset=34)
        self.builder.emit(CPU6502.JMP(next_lbl.name))

        # Ripristino vita (max 5) e aggiornamento icona su Screen RAM
        self.builder.add_label(health_lbl)
        self.builder.emit(CPU6502.LDA(lives_mgr.lives_addr, AddressingMode.ZERO_PAGE))
        self.builder.emit(CPU6502.emit("CMP", 0x05, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BCS", next_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.emit("TAY", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.LDA(0x53))
        self.builder.emit(CPU6502.STA(Word(lives_mgr.DEFAULT_SCREEN_RAM), AddressingMode.ABSOLUTE_Y))
        self.builder.emit(CPU6502.LDA(0x07))
        self.builder.emit(CPU6502.STA(Word(lives_mgr.COLOR_RAM_BASE), AddressingMode.ABSOLUTE_Y))
        self.builder.emit(CPU6502.emit("INC", lives_mgr.lives_addr.value, AddressingMode.ZERO_PAGE))

        self.builder.add_label(next_lbl)
        self.builder.emit(CPU6502.emit("INX", mode=AddressingMode.IMPLIED))
        self.builder.emit(CPU6502.emit("CPX", self.max_items, AddressingMode.IMMEDIATE))
        self.builder.emit(CPU6502.emit("BEQ", done_lbl.name, AddressingMode.ABSOLUTE))
        self.builder.emit(CPU6502.JMP(loop_lbl.name))
        self.builder.add_label(done_lbl)
