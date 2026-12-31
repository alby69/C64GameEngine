"""Mappatura registri dei chip dedicati MOS 6569 (VIC-II), 6581/8580 (SID) e 6526 (CIA1/CIA2)."""

from ..core.types import Word


class VIC2:
    BASE = Word(0xD000)
    SP0X = Word(0xD000)
    SP0Y = Word(0xD001)
    SP1X = Word(0xD002)
    SP1Y = Word(0xD003)
    SP2X = Word(0xD004)
    SP2Y = Word(0xD005)
    SP3X = Word(0xD006)
    SP3Y = Word(0xD007)
    SP4X = Word(0xD008)
    SP4Y = Word(0xD009)
    SP5X = Word(0xD00A)
    SP5Y = Word(0xD00B)
    SP6X = Word(0xD00C)
    SP6Y = Word(0xD00D)
    SP7X = Word(0xD00E)
    SP7Y = Word(0xD00F)

    MSB_X = Word(0xD010)
    CR1 = Word(0xD011)
    RASTER = Word(0xD012)
    SPENA = Word(0xD015)
    CR2 = Word(0xD016)
    MEMPTR = Word(0xD018)
    IRFLAGS = Word(0xD019)
    IRMASK = Word(0xD01A)
    SPSPLCL = Word(0xD01E)
    BORDERCOLOR = Word(0xD020)
    BGCOLOR0 = Word(0xD021)

    SP0COL = Word(0xD027)
    SP1COL = Word(0xD028)
    SP2COL = Word(0xD029)
    SP3COL = Word(0xD02A)
    SP4COL = Word(0xD02B)
    SP5COL = Word(0xD02C)
    SP6COL = Word(0xD02D)
    SP7COL = Word(0xD02E)


class SID:
    BASE = Word(0xD400)
    V1_FREQ_LO = Word(0xD400)
    V1_FREQ_HI = Word(0xD401)
    V1_PW_LO = Word(0xD402)
    V1_PW_HI = Word(0xD403)
    V1_CR = Word(0xD404)
    V1_AD = Word(0xD405)
    V1_SR = Word(0xD406)

    V2_FREQ_LO = Word(0xD407)
    V2_FREQ_HI = Word(0xD408)
    V2_PW_LO = Word(0xD409)
    V2_PW_HI = Word(0xD40A)
    V2_CR = Word(0xD40B)
    V2_AD = Word(0xD40C)
    V2_SR = Word(0xD40D)

    V3_FREQ_LO = Word(0xD40E)
    V3_FREQ_HI = Word(0xD40F)
    V3_PW_LO = Word(0xD410)
    V3_PW_HI = Word(0xD411)
    V3_CR = Word(0xD412)
    V3_AD = Word(0xD413)
    V3_SR = Word(0xD414)

    SIGVOL = Word(0xD418)


class CIA1:
    BASE = Word(0xDC00)
    PRA = Word(0xDC00)  # Joystick Port 2 / colonne tastiera
    PRB = Word(0xDC01)  # Joystick Port 1 / righe tastiera
    ICR = Word(0xDC0D)


class CIA2:
    BASE = Word(0xDD00)
    PRA = Word(0xDD00)  # Bank VIC-II / bus seriale IEC 1541
    PRB = Word(0xDD01)
    ICR = Word(0xDD0D)
