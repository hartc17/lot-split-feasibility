from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np
from shapely.affinity import affine_transform
from shapely.geometry.base import BaseGeometry

from app.engine.geometry import interior_normal
from app.engine.types import (
    ConstraintInput,
    ParcelGeometryInput,
    ScenarioResult,
    StructureInput,
)

LOCAL_INWARD = np.array([0.0, 1.0])


@dataclass(frozen=True)
class FrontageFrame:
    """
    Rigid transform between map coordinates and a frame aligned to the road.

    In the local frame the frontage starts at the origin and runs along +x, and the parcel
    interior lies toward +y. Split strategies only work in this frame: they treat x as distance
    along the road and y as depth, which is meaningless in map coordinates.
    """

    origin: np.ndarray
    along: np.ndarray
    inward: np.ndarray

    @classmethod
    def from_parcel(cls, parcel: ParcelGeometryInput) -> FrontageFrame:
        coords = parcel.frontage_edge.coords
        start, end = np.array(coords[0]), np.array(coords[-1])
        inward = interior_normal(parcel.frontage_edge, parcel.boundary)
        # Deriving "along" from "inward" keeps the transform a pure rotation, never a mirror image.
        along = np.array([inward[1], -inward[0]])
        origin = start if (end - start) @ along > 0 else end
        return cls(origin=origin, along=along, inward=inward)

    def _to_local(self, geometry: BaseGeometry) -> BaseGeometry:
        (ax, ay), (ix, iy) = self.along, self.inward
        return affine_transform(
            geometry, [ax, ay, ix, iy, -self.origin @ self.along, -self.origin @ self.inward]
        )

    def _to_map(self, geometry: BaseGeometry) -> BaseGeometry:
        (ax, ay), (ix, iy) = self.along, self.inward
        return affine_transform(geometry, [ax, ix, ay, iy, *self.origin])

    def localize_parcel(self, parcel: ParcelGeometryInput) -> ParcelGeometryInput:
        frontage = self._to_local(parcel.frontage_edge)
        if frontage.coords[0][0] > frontage.coords[-1][0]:
            frontage = frontage.reverse()
        return replace(
            parcel,
            boundary=self._to_local(parcel.boundary),
            frontage_edge=frontage,
            other_roads=[self._to_local(road) for road in parcel.other_roads],
        )

    def localize_structures(self, structures: list[StructureInput]) -> list[StructureInput]:
        return [replace(s, footprint=self._to_local(s.footprint)) for s in structures]

    def localize_constraints(self, constraints: list[ConstraintInput]) -> list[ConstraintInput]:
        return [replace(c, geometry=self._to_local(c.geometry)) for c in constraints]

    def restore_scenario(self, scenario: ScenarioResult) -> ScenarioResult:
        lots = [
            replace(
                lot,
                geometry=self._to_map(lot.geometry),
                buildable_area=self._to_map(lot.buildable_area),
            )
            for lot in scenario.resulting_lots
        ]
        return replace(scenario, resulting_lots=lots)
