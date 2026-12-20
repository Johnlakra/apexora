import pytest
from app.pricing.engine import OptionRow, PriceRow, PricingError, Selection, TaxConfig, calculate

PRICES = [
    PriceRow(3, market=200_000_00, selling=170_000_00, child_with_bed=150_000_00, child_without_bed=120_000_00, infant=20_000_00, single_supplement=60_000_00),
    PriceRow(4, market=470_000_00, selling=420_000_00, single_supplement=90_000_00),
]
OPTIONS = [
    OptionRow("louvre", "Louvre Museum", 0, None, True, "paris-day6"),
    OptionRow("disney", "Disneyland Paris", 12_000_00, 9_000_00, False, "paris-day6"),
    OptionRow("jungfrau", "Jungfraujoch", 18_000_00, None, False),
    OptionRow("seine", "Seine cruise", 3_000_00, None, True),
]
NOTAX = TaxConfig(gst_percent=0, tcs_percent=2, is_international=False)


def test_defaults_two_adults():
    r = calculate(PRICES, OPTIONS, Selection(hotel_class=4, adults=2), NOTAX)
    assert r["subtotal_paise"] == 2 * 420_000_00
    assert r["savings_paise"] == 2 * 50_000_00
    assert set(r["selected_options"]) == {"louvre", "seine"}
    assert r["tcs_paise"] == 0


def test_swap_group_and_add_and_remove_with_children():
    sel = Selection(hotel_class=3, adults=2, child_ages=[8, 4, 1], options=["disney", "jungfrau"])
    r = calculate(PRICES, OPTIONS, sel, NOTAX)
    base = 2 * 170_000_00 + 150_000_00 + 120_000_00 + 20_000_00
    disney = 2 * 12_000_00 + 2 * 9_000_00          # adults + 2 paying children
    jungfrau = 4 * 18_000_00                        # child price falls back to adult
    seine_removed = -(4 * 3_000_00)                 # default removed
    assert r["subtotal_paise"] == base + disney + jungfrau + seine_removed
    assert "louvre" not in r["selected_options"]


def test_group_default_kept_when_none_chosen():
    r = calculate(PRICES, OPTIONS, Selection(hotel_class=4, options=["seine"]), NOTAX)
    assert "louvre" in r["selected_options"]


def test_two_in_group_rejected():
    with pytest.raises(PricingError):
        calculate(PRICES, OPTIONS, Selection(hotel_class=4, options=["louvre", "disney"]), NOTAX)


def test_teen_counts_as_adult_and_tcs_international():
    tax = TaxConfig(gst_percent=5, tcs_percent=2, is_international=True)
    r = calculate(PRICES, OPTIONS, Selection(hotel_class=4, adults=1, child_ages=[14]), tax)
    sub = 2 * 420_000_00
    gst = round(sub * 0.05)
    assert r["travellers"]["adults"] == 2
    assert r["gst_paise"] == gst
    assert r["tcs_paise"] == round((sub + gst) * 0.02)
    assert r["total_paise"] == sub + gst + r["tcs_paise"]


def test_single_room_and_departure_delta():
    r = calculate(PRICES, OPTIONS, Selection(hotel_class=4, adults=1, single_rooms=1, departure_delta=10_000_00), NOTAX)
    assert r["subtotal_paise"] == 420_000_00 + 90_000_00 + 10_000_00


def test_missing_class_and_unknown_option():
    with pytest.raises(PricingError):
        calculate(PRICES, OPTIONS, Selection(hotel_class=5), NOTAX)
    with pytest.raises(PricingError):
        calculate(PRICES, OPTIONS, Selection(hotel_class=4, options=["nope"]), NOTAX)
