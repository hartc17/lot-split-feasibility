"""Puts what is known about a parcel's zoning into words, for the form and for saved results."""

import logging

from app.adapters.zoning import ZoningUnavailableError, load_rules, load_source
from app.api.schemas import DistrictRules, OverlayInfo, RuleValues, ZoningContext, ZoningInfo
from app.models import ZoningDistrict, ZoningSource

_LOG = logging.getLogger(__name__)


def describe_zoning(context: ZoningContext) -> ZoningInfo | None:
    """None when the zoning map is no longer on file.

    Only codes and names come from the browser. Rules, links and effects come from our tables, so a
    shared report cannot carry someone else's.
    """
    source = load_source(context.source_id)
    if source is None:
        return None
    overlays = [
        OverlayInfo(
            name=f"{known['name']}: {overlay.name}" if overlay.name else known["name"],
            effect=known["effect"],
            url=known["url"],
            changes_rules=known["changes_rules"],
        )
        for overlay in context.overlays
        if (known := source.overlays.get(str(overlay.layer_id)))
    ]
    codes = {d.code for d in context.districts}
    rules = load_rules(source, codes.pop()) if len(codes) == 1 else None
    is_single = len(context.districts) == 1 and context.fully_covered
    return ZoningInfo(
        place=source.jurisdiction.name,
        code_url=source.jurisdiction.zoning_ordinance_url,
        districts=context.districts,
        fully_covered=context.fully_covered,
        overlays=overlays,
        rules=_rules(source, rules) if rules else None,
        rules_apply=is_single and not any(o.changes_rules for o in overlays),
    )


def describe_for_results(context: ZoningContext | None) -> ZoningInfo | None:
    """Results are still worth having when the zoning cannot be described. They list it as not checked."""
    if context is None:
        return None
    try:
        return describe_zoning(context)
    except ZoningUnavailableError:
        _LOG.warning("Results were given without a description of the zoning")
        return None


def is_in_doubt(zoning: ZoningInfo | None) -> bool:
    """Whether this property is known to have rules that the ones entered may leave out."""
    return zoning is not None and (
        not zoning.rules_apply or any(d.conditional for d in zoning.districts)
    )


def _rules(source: ZoningSource, district: ZoningDistrict) -> DistrictRules:
    jurisdiction = source.jurisdiction
    return DistrictRules(
        values=RuleValues(
            min_lot_area_sqft=district.min_lot_area_sqft,
            min_lot_width_ft=district.min_lot_width_ft,
            setback_front_ft=district.setback_front_ft,
            setback_side_ft=district.setback_side_ft,
            setback_rear_ft=district.setback_rear_ft,
            requires_public_road_frontage=district.requires_public_road_frontage,
            allows_flag_lots=district.allows_flag_lots,
            minor_subdivision_threshold=jurisdiction.minor_subdivision_threshold,
        ),
        section=district.source_ordinance_section,
        url=district.source_url,
        checked_on=district.last_verified_date,
        not_tested=_not_tested(district, jurisdiction.minor_subdivision_process_notes),
    )


def _not_tested(district: ZoningDistrict, process_notes: str | None) -> list[str]:
    """The rules the engine has no input for."""
    notes = []
    if district.min_lot_depth_ft:
        notes.append(f"Each lot must be at least {district.min_lot_depth_ft} ft deep.")
    if district.max_density_units_per_acre:
        homes = f"{district.max_density_units_per_acre:g}"
        notes.append(
            f"At most {homes} home{'' if homes == '1' else 's'} per acre of the whole site."
        )
    if (
        district.setback_side_corner_ft
        and district.setback_side_corner_ft > district.setback_side_ft
    ):
        notes.append(
            f"On a corner lot, the setback from the side street is {district.setback_side_corner_ft} ft."
        )
    for text in (district.notes, process_notes):
        notes.extend((text or "").splitlines())
    return notes
