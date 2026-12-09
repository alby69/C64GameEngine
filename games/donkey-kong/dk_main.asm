; =============================================================================
; DONKEY KONG (25m) - dk_main.asm
; =============================================================================
; Gioco Donkey Kong (Stage 1 - 25m) per Commodore 64 su C64GameEngine.
; Moduli dell'engine usati:
;   - sprite_mux.asm          (multiplexer 24 sprite: DK 4x, Jumpman, Pauline, barili, fiamme)
;   - tilemap.asm             (schermate 40x25 e plot fiamma bidone)
;   - tile_collision_ext.asm  (mappa attributi secondaria travi/scale/scale rotte)
;   - object_pool.asm         (pool barili e fiamme integrato con sprite_mux)
;   - platformer_physics.asm  (gravita', pendenze a gradini, probabilita' discesa scale)
;   - platformer_player.asm   (stati IDLE/WALK/CLIMB/JUMP e aggancio scale)
;   - collision.asm / input.asm / sid_driver.asm / text.asm / math.asm
;
; COMPILAZIONE:
;   make game GAME=donkey-kong
;   acme -f cbm -o games/donkey-kong/donkey_kong.prg -I engine -I games/donkey-kong games/donkey-kong/dk_main.asm
; =============================================================================

* = $0801
basic_header:
    !byte $0B, $08, $0A, $00, $9E, $32, $30, $36, $34, $00, $00, $00

* = $0810
    jmp dk_entry

* = $0813
!src "dk_config.inc"
!src "engine.asm"
!src "dk_sprites.asm"
!src "dk_charset.asm"

* = $3800
!src "dk_hud.asm"
!src "dk_screens.asm"

; -----------------------------------------------------------------------------
; dk_entry - Punto d'ingresso principale
; -----------------------------------------------------------------------------
dk_entry:
    sei
    cld
    jsr dk_init
    cli

dk_main_loop:
    jsr dk_wait_frame
    jsr input_read_kbd
    jsr input_read_joy_any
    jsr dk_update
    jsr sid_tick
    jmp dk_main_loop

; Attende nuovo frame tramite contatore MUX_FRM dell'IRQ raster
dk_wait_frame:
    lda MUX_FRM
.dk_wf_spin:
    cmp MUX_FRM
    beq .dk_wf_spin
    rts

; -----------------------------------------------------------------------------
; dk_init - Inizializzazione generale tramite sole API dell'engine
; -----------------------------------------------------------------------------
dk_init:
    jsr sid_init
    jsr vic_init
    jsr sprite_init
    jsr input_init
    jsr text_init
    jsr mux_init
    jsr pphys_init

    ; Charset personalizzato a $3000 ($D018 = $1C)
    jsr vic_set_charset_3000

    ; Collega mappa attributi 40x25 per tile_collision_ext.asm
    lda #<dk_stage1_attr
    sta ZP_SRC
    lda #>dk_stage1_attr
    sta ZP_SRC + 1
    jsr tcoll_set_map

    ; Collega callback aggiornamento barili/fiamme al pool oggetti
    lda #10
    jsr pool_init
    lda #<dk_pool_entity_update
    ldx #>dk_pool_entity_update
    jsr pool_set_updater

    lda #$00
    sta DK_SCORE_0
    sta DK_SCORE_1
    sta DK_SCORE_2
    sta DK_HI_2
    lda #$50
    sta DK_HI_1
    lda #$00
    sta DK_HI_0
    lda #$01
    sta DK_LEVEL

    jsr dk_enter_title
    rts

; -----------------------------------------------------------------------------
; dk_enter_title - Mostra schermata titolo con DK e Jumpman animati
; -----------------------------------------------------------------------------
dk_enter_title:
    lda #DK_STATE_TITLE
    sta DK_STATE
    jsr sid_mute
    jsr mux_begin_frame
    jsr mux_publish
    jsr dk_draw_title_screen

    lda #$01
    sta DK_WAIT_FIRE
    lda #$00
    sta DK_FRAME
    rts

; -----------------------------------------------------------------------------
; dk_start_game - Avvia partita Stage 1 (25m)
; -----------------------------------------------------------------------------
dk_start_game:
    lda #$00
    sta DK_SCORE_0
    sta DK_SCORE_1
    sta DK_SCORE_2
    lda #$03
    sta DK_LIVES
    lda #$01
    sta DK_LEVEL
    lda #120
    sta DK_BARREL_CD
    jsr dk_start_stage
    rts

; Prepara/ripristina lo stage corrente dopo avvio o perdita vita
dk_start_stage:
    lda #DK_STATE_PLAYING
    sta DK_STATE

    lda #$50
    sta DK_BONUS_HI
    lda #$00
    sta DK_BONUS_LO
    sta DK_HAMMER_ON
    sta DK_HAMMER_TMR
    sta DK_DK_ANIM
    sta DK_JUMP_SCORED
    sta DK_FIRE_SPAWNED
    sta DK_PREV_STATE

    lda #$01
    sta DK_HAM1_AVAIL
    sta DK_HAM2_AVAIL
    lda #120
    sta DK_BONUS_TMR
    lda #45
    sta DK_DK_TMR

    lda #10
    jsr pool_init
    lda #<dk_pool_entity_update
    ldx #>dk_pool_entity_update
    jsr pool_set_updater

    jsr dk_draw_stage1
    jsr dk_hud_draw

    ; Inizializza giocatore tramite platformer_player.asm (usa sprite_mux)
    lda #DK_SPAWN_X
    sta ZP_TMP_X
    lda #$00
    sta ZP_TMP_HI
    lda #DK_SPAWN_Y
    sta ZP_TMP_Y
    lda #DK_BLK_JM_WR0
    ldx #COLOR_LIGHTRED
    ldy #$FF                    ; render via sprite_mux
    jsr pply_init
    rts

; -----------------------------------------------------------------------------
; dk_update - Macchina a stati principale
; -----------------------------------------------------------------------------
dk_update:
    inc DK_FRAME
    lda DK_STATE
    cmp #DK_STATE_TITLE
    beq .dk_st_title
    cmp #DK_STATE_PLAYING
    bne .dk_st_chk_clr
    jmp .dk_st_playing
.dk_st_chk_clr:
    cmp #DK_STATE_CLEAR
    bne .dk_st_chk_die
    jmp .dk_st_clear
.dk_st_chk_die:
    cmp #DK_STATE_DYING
    bne .dk_st_over
    jmp .dk_st_dying
.dk_st_over:
    jmp .dk_st_gameover

; --- STATO TITOLO ---
.dk_st_title:
    jsr dk_render_title_sprites
    jsr .dk_check_start_btn
    beq .dk_title_rel
    lda DK_WAIT_FIRE
    bne .dk_title_wait
    jsr dk_start_game
    lda #SID_SFX_BLIP
    jsr sid_play_sfx
    rts
.dk_title_rel:
    lda #$00
    sta DK_WAIT_FIRE
.dk_title_wait:
    rts

; Controlla FIRE o SPAZIO -> A=1 se premuto
.dk_check_start_btn:
    lda #JOY_FIRE
    jsr input_is_pressed
    bne .dk_btn_yes
    lda #$20
    jsr input_key_pressed
    bne .dk_btn_yes
    lda #$00
    rts
.dk_btn_yes:
    lda #$01
    rts

; Disegna DK e Jumpman animati sulla schermata titolo via sprite_mux
dk_render_title_sprites:
    jsr mux_begin_frame
    lda #148
    sta ZP_TMP_X
    lda #$00
    sta ZP_TMP_HI
    lda #118
    sta ZP_TMP_Y
    lda #DK_BLK_DK_TL
    ldy #COLOR_ORANGE
    jsr mux_add_sprite

    lda #172
    sta ZP_TMP_X
    lda #118
    sta ZP_TMP_Y
    lda #DK_BLK_DK_TR
    ldy #COLOR_ORANGE
    jsr mux_add_sprite

    lda #148
    sta ZP_TMP_X
    lda #139
    sta ZP_TMP_Y
    lda #DK_BLK_DK_BL
    ldy #COLOR_ORANGE
    jsr mux_add_sprite

    lda #172
    sta ZP_TMP_X
    lda #139
    sta ZP_TMP_Y
    lda #DK_BLK_DK_BR
    ldy #COLOR_ORANGE
    jsr mux_add_sprite

    jsr mux_publish
    rts

; --- STATO PLAYING ---
.dk_st_playing:
    lda PPLY_STATE
    sta DK_PREV_STATE

    ; 1. Aggiorna giocatore (platformer_player.asm)
    jsr pply_update

    ; Suono salto sul fronte di salita in STATE_JUMP
    lda DK_PREV_STATE
    cmp #PPLY_STATE_JUMP
    beq .dk_no_jmp_sfx
    lda PPLY_STATE
    cmp #PPLY_STATE_JUMP
    bne .dk_no_jmp_sfx
    lda PPLY_VY
    bpl .dk_no_jmp_sfx
    lda #$00
    sta DK_JUMP_SCORED
    lda #SID_SFX_BLIP
    jsr sid_play_sfx
.dk_no_jmp_sfx:

    ; 2. Timer Martello
    lda DK_HAMMER_ON
    beq .dk_chk_ham_pickup
    dec DK_HAMMER_TMR
    bne .dk_dk_logic
    lda #$00
    sta DK_HAMMER_ON
    jmp .dk_dk_logic

.dk_chk_ham_pickup:
    ; Controlla raccolta martello 1 (verifica anche byte alto X = 0)
    lda DK_HAM1_AVAIL
    beq .dk_chk_ham2
    lda PPLY_X_HI
    bne .dk_chk_ham2
    lda PPLY_X_LO
    sta ZP_TMP_X
    lda PPLY_Y
    sta ZP_TMP_Y
    lda #DK_HAM1_X
    sta ZP_ARG
    lda #DK_HAM1_Y
    sta ZP_ARG2
    lda #14
    ldx #16
    jsr coll_check_aabb
    beq .dk_chk_ham2
    lda #$00
    sta DK_HAM1_AVAIL
    jsr .dk_activate_hammer

.dk_chk_ham2:
    lda DK_HAM2_AVAIL
    beq .dk_dk_logic
    lda PPLY_X_HI
    cmp #>DK_HAM2_X
    bne .dk_dk_logic
    lda PPLY_X_LO
    sta ZP_TMP_X
    lda PPLY_Y
    sta ZP_TMP_Y
    lda #DK_HAM2_X & $FF
    sta ZP_ARG
    lda #DK_HAM2_Y
    sta ZP_ARG2
    lda #14
    ldx #16
    jsr coll_check_aabb
    beq .dk_dk_logic
    lda #$00
    sta DK_HAM2_AVAIL
    jsr .dk_activate_hammer

; 3. Donkey Kong lancia barili
.dk_dk_logic:
    lda DK_DK_ANIM
    beq .dk_dk_wait
    dec DK_DK_ANIM
    jmp .dk_update_pool

.dk_dk_wait:
    dec DK_DK_TMR
    bne .dk_update_pool
    lda DK_BARREL_CD
    sta DK_DK_TMR
    lda #18
    sta DK_DK_ANIM

    ; Spawn barile nell'object pool
    lda #DK_BARREL_X
    sta ZP_TMP_X
    lda #$00
    sta ZP_TMP_HI
    lda #DK_BARREL_Y
    sta ZP_TMP_Y
    lda #DK_ENT_BARREL
    sta ZP_ARG
    lda #$01                    ; rotola verso destra (+1)
    sta ZP_ARG2
    lda #DK_BLK_BARREL0
    ldy #COLOR_ORANGE
    jsr pool_spawn
    lda #SID_SFX_BEAT_LO
    jsr sid_play_sfx

; 4. Aggiorna tutti gli oggetti nel pool (barili + fiamme)
.dk_update_pool:
    jsr pool_update_all

    ; 5. Controllo collisione Giocatore vs Pool (AABB)
    lda PPLY_X_LO
    clc
    adc #12
    sta ZP_TMP_X
    lda PPLY_X_HI
    adc #$00
    sta ZP_TMP_HI
    lda PPLY_Y
    clc
    adc #10
    sta ZP_TMP_Y
    lda #10                     ; halfW
    sta ZP_ARG
    lda #10                     ; halfH
    sta ZP_ARG2
    jsr check_aabb_pool
    cmp #$FF
    beq .dk_chk_jump_over

    ; Impatto rilevato sullo slot A!
    tax
    lda DK_HAMMER_ON
    beq .dk_player_hit
    ; Distrugge barile col martello (+300 punti!)
    jsr pool_despawn
    lda #$03
    jsr dk_add_score_100
    jsr dk_hud_draw
    lda #SID_SFX_EXPLOSION
    jsr sid_play_sfx
    jmp .dk_chk_goal

.dk_player_hit:
    lda #DK_STATE_DYING
    sta DK_STATE
    lda #60
    sta DK_DYING_TMR
    lda #SID_SFX_EXPLOSION
    jsr sid_play_sfx
    rts

; Controlla salto sopra un barile (+100 punti una volta per salto)
.dk_chk_jump_over:
    lda PPLY_STATE
    cmp #PPLY_STATE_JUMP
    bne .dk_chk_goal
    lda DK_JUMP_SCORED
    bne .dk_chk_goal
    lda PPLY_X_LO
    clc
    adc #12
    sta ZP_TMP_X
    lda PPLY_X_HI
    adc #$00
    sta ZP_TMP_HI
    lda PPLY_Y
    clc
    adc #24
    sta ZP_TMP_Y
    lda #10
    sta ZP_ARG
    lda #14
    sta ZP_ARG2
    jsr check_aabb_pool
    cmp #$FF
    beq .dk_chk_goal
    lda #$01
    sta DK_JUMP_SCORED
    lda #$01
    jsr dk_add_score_100
    jsr dk_hud_draw
    lda #SID_SFX_BLIP
    jsr sid_play_sfx

; 6. Controllo salvataggio Pauline (vittoria stage)
.dk_chk_goal:
    lda PPLY_X_HI
    bne .dk_tick_bonus
    lda PPLY_X_LO
    sta ZP_TMP_X
    lda PPLY_Y
    sta ZP_TMP_Y
    lda #DK_PAULINE_X
    sta ZP_ARG
    lda #DK_PAULINE_Y
    sta ZP_ARG2
    lda #16
    ldx #16
    jsr coll_check_aabb
    beq .dk_tick_bonus

    ; Stage completato!
    lda #DK_STATE_CLEAR
    sta DK_STATE
    lda #90
    sta DK_CLEAR_TMR
    lda DK_BONUS_HI
    jsr dk_add_score_100
    jsr dk_hud_draw
    lda #SID_SFX_HYPERSPACE
    jsr sid_play_sfx
    rts

; 7. Countdown Bonus e animazione fiamma bidone
.dk_tick_bonus:
    lda DK_FRAME
    and #$0F
    bne .dk_no_flame_upd
    lda DK_FRAME
    and #$10
    beq .dk_fl_a
    lda #$69
    jmp .dk_fl_plot
.dk_fl_a:
    lda #$6A
.dk_fl_plot:
    sta ZP_TMP
    lda #COLOR_YELLOW
    sta ZP_ARG
    lda ZP_TMP
    ldx #3
    ldy #19
    jsr tilemap_plot
.dk_no_flame_upd:

    dec DK_BONUS_TMR
    bne .dk_render_play
    lda #120
    sta DK_BONUS_TMR
    sed
    sec
    lda DK_BONUS_HI
    sbc #$01
    bcs .dk_bonus_ok
    lda #$00
.dk_bonus_ok:
    sta DK_BONUS_HI
    cld
    jsr dk_hud_draw

.dk_render_play:
    jsr dk_render_all_sprites
    rts

.dk_activate_hammer:
    lda #$01
    sta DK_HAMMER_ON
    lda #250
    sta DK_HAMMER_TMR
    lda #SID_SFX_UFO
    jsr sid_play_sfx
    rts

; --- STATO LEVEL CLEAR ---
.dk_st_clear:
    lda DK_CLEAR_TMR
    cmp #88
    bne .dk_clr_wait
    lda #COLOR_YELLOW
    jsr text_set_color
    lda #12
    ldx #10
    jsr text_gotoxy
    lda #>dk_str_clear
    ldx #<dk_str_clear
    jsr text_print
.dk_clr_wait:
    dec DK_CLEAR_TMR
    bne .dk_clr_done
    inc DK_LEVEL
    lda DK_BARREL_CD
    sec
    sbc #15
    cmp #55
    bcs .dk_cd_ok
    lda #55
.dk_cd_ok:
    sta DK_BARREL_CD
    jsr dk_start_stage
.dk_clr_done:
    rts

; --- STATO DYING ---
.dk_st_dying:
    dec DK_DYING_TMR
    bne .dk_die_wait
    dec DK_LIVES
    beq .dk_go_gameover
    jsr dk_start_stage
    rts
.dk_go_gameover:
    lda #DK_STATE_OVER
    sta DK_STATE
    lda #$01
    sta DK_WAIT_FIRE
    jsr mux_begin_frame
    jsr mux_publish
    lda #COLOR_LIGHTRED
    jsr text_set_color
    lda #11
    ldx #15
    jsr text_gotoxy
    lda #>dk_str_gameover
    ldx #<dk_str_gameover
    jsr text_print
    lda #COLOR_WHITE
    jsr text_set_color
    lda #13
    ldx #10
    jsr text_gotoxy
    lda #>dk_str_press
    ldx #<dk_str_press
    jsr text_print
.dk_die_wait:
    rts

; --- STATO GAMEOVER ---
.dk_st_gameover:
    jsr .dk_check_start_btn
    beq .dk_over_rel
    lda DK_WAIT_FIRE
    bne .dk_over_wait
    jsr dk_enter_title
    rts
.dk_over_rel:
    lda #$00
    sta DK_WAIT_FIRE
.dk_over_wait:
    rts

; -----------------------------------------------------------------------------
; dk_pool_entity_update - Callback per ogni barile / fiamma attivo (X = slot)
; Sfrutta platformer_physics.asm (pphys_step_pool_entity / pphys_try_ladder_down).
; -----------------------------------------------------------------------------
dk_pool_entity_update:
    lda POOL_ACTIVE,x
    cmp #DK_ENT_FIREBALL
    bne .dk_upd_barrel
    jmp .dk_upd_fireball

.dk_upd_barrel:
    inc POOL_TIMER,x
    lda POOL_STATE,x
    bne .dk_barrel_descend

    ; Stato 0: rotola lungo trave inclinata con gravita'
    jsr pphys_step_pool_entity

    ; Inversione direzione ai bordi travi (X < 40 -> +1, X > 304 -> -1)
    lda POOL_X_HI,x
    beq .dk_bar_chk_left
    lda POOL_X_LO,x
    cmp #<304
    bcc .dk_bar_anim
    lda #$FF
    sta POOL_VX,x
    jmp .dk_bar_anim

.dk_bar_chk_left:
    lda POOL_X_LO,x
    cmp #44
    bcs .dk_bar_chk_oil
    ; Se in fondo al bidone dell'olio (Y >= 190), despawn e spawna Fiamma!
    lda POOL_Y,x
    cmp #192
    bcc .dk_bar_rev_right
    jmp .dk_barrel_hit_oil
.dk_bar_rev_right:
    lda #$01
    sta POOL_VX,x
    jmp .dk_bar_anim

.dk_bar_chk_oil:
    ; Probabilita' discesa scala tramite math_rand dell'engine
    lda POOL_TIMER,x
    and #$03
    bne .dk_bar_anim
    jsr pphys_try_ladder_down
    beq .dk_bar_anim
    lda #$01
    sta POOL_STATE,x
    lda #DK_BLK_BARREL_DN
    sta POOL_SPR,x
    rts

.dk_bar_anim:
    lda POOL_TIMER,x
    and #$04
    lsr
    lsr
    clc
    adc #DK_BLK_BARREL0
    sta POOL_SPR,x
    rts

; Stato 1: barile scende lungo la scala
.dk_barrel_descend:
    inc POOL_Y,x
    inc POOL_Y,x
    lda POOL_X_LO,x
    clc
    adc #12
    sta ZP_TMP_X
    lda POOL_X_HI,x
    adc #$00
    sta ZP_TMP_HI
    lda POOL_Y,x
    clc
    adc #21
    sta ZP_TMP_Y
    jsr check_tile_below
    bcc .dk_bdesc_done

    ; Arrivato sulla trave inferiore: inverti direzione e torna a rotolare
    lda #$00
    sta POOL_STATE,x
    lda POOL_VX,x
    eor #$FF
    clc
    adc #$01
    sta POOL_VX,x
    lda #DK_BLK_BARREL0
    sta POOL_SPR,x
.dk_bdesc_done:
    rts

.dk_barrel_hit_oil:
    jsr pool_despawn
    lda DK_FIRE_SPAWNED
    cmp #$02
    bcs .dk_bho_done
    inc DK_FIRE_SPAWNED
    lda #DK_OIL_X + 12
    sta ZP_TMP_X
    lda #$00
    sta ZP_TMP_HI
    lda #DK_OIL_Y
    sta ZP_TMP_Y
    lda #DK_ENT_FIREBALL
    sta ZP_ARG
    lda #$01
    sta ZP_ARG2
    lda #DK_BLK_FIRE0
    ldy #COLOR_YELLOW
    jsr pool_spawn
.dk_bho_done:
    rts

; Aggiornamento Fiamma / Fireball errante
.dk_upd_fireball:
    inc POOL_TIMER,x
    lda POOL_TIMER,x
    and #$01
    bne .dk_fire_anim
    jsr pphys_step_pool_entity
    lda POOL_X_HI,x
    bne .dk_fire_chk_max
    lda POOL_X_LO,x
    cmp #44
    bcs .dk_fire_rnd_turn
    lda #$01
    sta POOL_VX,x
    jmp .dk_fire_anim
.dk_fire_chk_max:
    lda POOL_X_LO,x
    cmp #<304
    bcc .dk_fire_rnd_turn
    lda #$FF
    sta POOL_VX,x
    jmp .dk_fire_anim
.dk_fire_rnd_turn:
    lda POOL_TIMER,x
    and #$3F
    bne .dk_fire_anim
    txa
    pha
    jsr math_rand
    sta ZP_TMP
    pla
    tax
    lda ZP_TMP
    cmp #$20
    bcs .dk_fire_anim
    lda POOL_VX,x
    eor #$FF
    clc
    adc #$01
    sta POOL_VX,x
.dk_fire_anim:
    lda POOL_TIMER,x
    and #$04
    lsr
    lsr
    clc
    adc #DK_BLK_FIRE0
    sta POOL_SPR,x
    rts

; -----------------------------------------------------------------------------
; dk_render_all_sprites - Compone tutti gli sprite virtuali su sprite_mux.asm
; -----------------------------------------------------------------------------
dk_render_all_sprites:
    jsr mux_begin_frame

    ; 1. Donkey Kong (4 sprite 48x42)
    lda #DK_BOSS_X
    sta ZP_TMP_X
    lda #$00
    sta ZP_TMP_HI
    lda #DK_BOSS_Y
    sta ZP_TMP_Y
    lda DK_DK_ANIM
    beq .dk_pose_idle_tl
    lda #DK_BLK_DK_THRL
    jmp .dk_draw_tl
.dk_pose_idle_tl:
    lda #DK_BLK_DK_TL
.dk_draw_tl:
    ldy #COLOR_ORANGE
    jsr mux_add_sprite

    lda #DK_BOSS_X + 24
    sta ZP_TMP_X
    lda #DK_BOSS_Y
    sta ZP_TMP_Y
    lda DK_DK_ANIM
    beq .dk_pose_idle_tr
    lda #DK_BLK_DK_THRR
    jmp .dk_draw_tr
.dk_pose_idle_tr:
    lda #DK_BLK_DK_TR
.dk_draw_tr:
    ldy #COLOR_ORANGE
    jsr mux_add_sprite

    lda #DK_BOSS_X
    sta ZP_TMP_X
    lda #DK_BOSS_Y + 21
    sta ZP_TMP_Y
    lda #DK_BLK_DK_BL
    ldy #COLOR_ORANGE
    jsr mux_add_sprite

    lda #DK_BOSS_X + 24
    sta ZP_TMP_X
    lda #DK_BOSS_Y + 21
    sta ZP_TMP_Y
    lda #DK_BLK_DK_BR
    ldy #COLOR_ORANGE
    jsr mux_add_sprite

    ; 2. Pauline
    lda #DK_PAULINE_X
    sta ZP_TMP_X
    lda #$00
    sta ZP_TMP_HI
    lda #DK_PAULINE_Y
    sta ZP_TMP_Y
    lda #DK_BLK_PAULINE
    ldy #COLOR_LIGHTRED
    jsr mux_add_sprite

    ; 3. Martelli raccoglibili
    lda DK_HAM1_AVAIL
    beq .dk_draw_ham2
    lda #DK_HAM1_X
    sta ZP_TMP_X
    lda #$00
    sta ZP_TMP_HI
    lda #DK_HAM1_Y
    sta ZP_TMP_Y
    lda #DK_BLK_HAMMER
    ldy #COLOR_CYAN
    jsr mux_add_sprite

.dk_draw_ham2:
    lda DK_HAM2_AVAIL
    beq .dk_draw_player
    lda #<DK_HAM2_X
    sta ZP_TMP_X
    lda #>DK_HAM2_X
    sta ZP_TMP_HI
    lda #DK_HAM2_Y
    sta ZP_TMP_Y
    lda #DK_BLK_HAMMER
    ldy #COLOR_CYAN
    jsr mux_add_sprite

    ; 4. Jumpman + eventuale martello attivo oscillante
.dk_draw_player:
    jsr pply_draw
    lda DK_HAMMER_ON
    beq .dk_draw_pool
    lda DK_FRAME
    and #$04
    bne .dk_ham_front
    lda PPLY_X_LO
    sta ZP_TMP_X
    lda PPLY_X_HI
    sta ZP_TMP_HI
    lda PPLY_Y
    sec
    sbc #14
    sta ZP_TMP_Y
    jmp .dk_emit_ham
.dk_ham_front:
    lda PPLY_X_LO
    clc
    adc #14
    ldx PPLY_FACING
    beq .dk_hf_ok
    lda PPLY_X_LO
    sec
    sbc #14
.dk_hf_ok:
    sta ZP_TMP_X
    lda PPLY_X_HI
    sta ZP_TMP_HI
    lda PPLY_Y
    sta ZP_TMP_Y
.dk_emit_ham:
    lda #DK_BLK_JM_HAM
    ldy #COLOR_YELLOW
    jsr mux_add_sprite

    ; 5. Oggetti nel pool (barili + fiamme)
.dk_draw_pool:
    jsr pool_draw_all

    jsr mux_publish
    rts
