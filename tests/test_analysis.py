"""Analysis maths: probabilities, chance quality, geometry, ratings."""
import math

import analysis
import insights


def test_distribution_from_shots_sums_to_one():
    d = insights._dist_from_shots([0.5, 0.5])
    assert [round(x, 3) for x in d] == [0.25, 0.5, 0.25]
    assert math.isclose(sum(insights._dist_from_shots([0.1, 0.3, 0.76, 0.05])), 1.0)


def test_outcome_probabilities():
    certain_goal = insights._dist_from_shots([0.99])
    nothing = insights._dist_from_shots([])
    o = insights._outcome(certain_goal, nothing)
    assert o["home"] == 99 and o["away"] == 0
    even = insights._outcome(insights._poisson(1.2), insights._poisson(1.2))
    assert even["home"] == even["away"]


def test_location_xg_prefers_close_central_shots():
    close = analysis.location_xg((114, 40), [])
    far = analysis.location_xg((90, 40), [])
    wide = analysis.location_xg((114, 10), [])
    assert close > far and close > wide
    blocked = analysis.location_xg((114, 40), [(117, 40)])
    assert blocked < close


def test_geometry_helpers():
    assert analysis.in_triangle((110, 40), (100, 40), (120, 36), (120, 44))
    assert not analysis.in_triangle((110, 60), (100, 40), (120, 36), (120, 44))
    assert math.isclose(analysis.seg_dist((5, 5), (0, 0), (10, 0)), 5)


def test_rating_bounds():
    base = dict(goals=0, assists=0, xg=0, key_passes=0, tackles=0, interceptions=0, saves=0,
                passes=0, passes_completed=0, ball_losses=0, yellow_cards=0, red_cards=0)
    assert analysis.rating(base) == 6.0
    star = dict(base, goals=3, xg=2.5, key_passes=4, passes=50, passes_completed=48)
    assert analysis.rating(star) == 10.0
    bad = dict(base, ball_losses=30, red_cards=1)
    assert analysis.rating(bad) == 3.0


def test_attack_channel():
    assert insights._channel(5) == "left" and insights._channel(40) == "center" and insights._channel(75) == "right"
