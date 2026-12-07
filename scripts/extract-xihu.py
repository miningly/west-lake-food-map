"""Build the offline map snapshot from Geofabrik's Zhejiang OpenStreetMap extract."""
import argparse
import gzip
import json
from pathlib import Path

import osmium
from shapely import STRtree, box, from_wkb
from shapely.errors import GEOSException
from shapely.geometry import LineString, Point, mapping


WEST, SOUTH, EAST, NORTH = 119.76, 29.99, 120.41, 30.47
HANGZHOU = box(WEST, SOUTH, EAST, NORTH)
BUILDING_AREA = box(119.96, 30.045, 120.21, 30.39)
XIHU_CENTER = Point(120.105, 30.276)
HIGHWAYS = {
    "motorway": "major", "trunk": "major", "primary": "major",
    "secondary": "main", "tertiary": "main",
    "residential": "local", "unclassified": "local", "living_street": "local",
    "pedestrian": "path", "footway": "path", "cycleway": "path", "path": "path",
    "service": "local", "track": "path", "steps": "path",
}
DINING = {"restaurant", "fast_food", "food_court"}
WATER = {"river", "stream", "canal"}


def name_of(tags):
    return tags.get("name:zh-Hans") or tags.get("name:zh") or tags.get("name", "")


def round_coordinates(values):
    if isinstance(values[0], (int, float)):
        return [round(value, 5) for value in values]
    return [round_coordinates(value) for value in values]


def feature(geometry, **properties):
    geojson = mapping(geometry)
    return {
        "type": "Feature",
        "properties": {key: value for key, value in properties.items() if value},
        "geometry": {"type": geojson["type"], "coordinates": round_coordinates(geojson["coordinates"])},
    }


class Zhejiang(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.factory = osmium.geom.WKBFactory()
        self.boundary = []
        self.roads = []
        self.land = []
        self.labels = []
        self.restaurants = []

    def node(self, node):
        tags = node.tags
        dining = tags.get("amenity") in DINING
        label = tags.get("place") in {"suburb", "town", "neighbourhood", "quarter"} or (
            tags.get("tourism") == "attraction" and tags.get("wikidata"))
        if not (dining or label) or not node.location.valid() or not name_of(tags):
            return
        if HANGZHOU.covers(point := Point(node.location.lon, node.location.lat)):
            if dining:
                self.restaurant("node", node.id, point, tags)
            else:
                self.labels.append((point, name_of(tags), "landmark" if tags.get("tourism") else "area"))

    def way(self, way):
        tags = way.tags
        highway = (tags.get("highway") or "").removesuffix("_link")
        kind = HIGHWAYS.get(highway)
        waterway = tags.get("waterway") in WATER
        if not (kind or waterway) or tags.get("area") == "yes":
            return
        name = name_of(tags)
        if highway in {"footway", "path", "service", "steps", "track", "cycleway"} and not name:
            return
        if not any(WEST <= node.lon <= EAST and SOUTH <= node.lat <= NORTH
                   for node in way.nodes if node.location.valid()):
            return
        coords = [(node.lon, node.lat) for node in way.nodes if node.location.valid()]
        if len(set(coords)) < 2:
            return
        line = LineString(coords)
        if kind:
            self.roads.append((line, kind, name))
        else:
            self.land.append((line, "waterline", name))

    def area(self, area):
        tags = area.tags
        dining = tags.get("amenity") in DINING and name_of(tags)
        boundary = name_of(tags) == "西湖区" and tags.get("boundary") == "administrative"
        water = tags.get("natural") == "water" or tags.get("waterway") == "riverbank"
        green = (tags.get("natural") in {"wood", "wetland"} or
                 tags.get("leisure") in {"park", "garden", "nature_reserve"} or
                 tags.get("landuse") in {"forest", "grass", "recreation_ground"})
        building = tags.get("building") not in {None, "no"}
        if not (boundary or dining or water or green or building):
            return
        if not any(WEST <= node.lon <= EAST and SOUTH <= node.lat <= NORTH
                   for ring in area.outer_rings() for node in ring if node.location.valid()):
            return
        try:
            geometry = from_wkb(self.factory.create_multipolygon(area))
            if not geometry.is_valid:
                geometry = geometry.buffer(0)
            if geometry.is_empty:
                return
        except (RuntimeError, GEOSException):
            return
        if boundary and geometry.covers(XIHU_CENTER):
            self.boundary.append((area.orig_id(), geometry))
        if dining:
            self.restaurant("way" if area.from_way() else "relation", area.orig_id(), geometry.representative_point(), tags)
        if water or green or building:
            kind = "water" if water else "green" if green else "building"
            if kind != "building" or (geometry.area > 0.000000013 and BUILDING_AREA.intersects(geometry)):
                self.land.append((geometry, kind, name_of(tags)))

    def restaurant(self, kind, osm_id, point, tags):
        self.restaurants.append((point, {
            "id": f"{kind}/{osm_id}", "name": name_of(tags), "amenity": tags["amenity"],
            "cuisine": tags.get("cuisine", ""), "hours": tags.get("opening_hours", ""),
            "street": tags.get("addr:street", ""), "number": tags.get("addr:housenumber", ""),
        }))


def clipped_features(items, extent):
    for geometry, kind, name in items:
        if not extent.intersects(geometry):
            continue
        simplified = geometry.intersection(extent).simplify(0.000012)
        parts = simplified.geoms if simplified.geom_type == "GeometryCollection" else [simplified]
        for part in parts:
            if not part.is_empty and part.geom_type in {"LineString", "MultiLineString", "Polygon", "MultiPolygon"}:
                yield feature(part, kind=kind, name=name if kind != "building" else "")


def build_snapshot(data, timestamp):
    if not data.boundary:
        raise ValueError("Could not identify the Hangzhou Xihu district boundary")
    relation_id, district = max(data.boundary, key=lambda item: item[1].area)
    min_x, min_y, max_x, max_y = district.bounds
    extent = box(min_x - 0.19, min_y - 0.062, max_x + 0.19, max_y + 0.062).intersection(HANGZHOU)
    building_extent = box(*district.bounds).buffer(0.022)
    overview = [[round(min_x, 5), round(min_y, 5)], [round(max_x, 5), round(max_y, 5)]]
    named_roads = [(line, name) for line, _, name in data.roads if name and extent.intersects(line)]
    road_index = STRtree([line for line, _ in named_roads])
    restaurants = []
    for point, details in sorted(data.restaurants, key=lambda item: (not item[1]["street"], not item[1]["hours"])):
        if not district.covers(point):
            continue
        if any(place["name"] == details["name"] and Point(place["position"]).distance(point) < 0.0004
               for place in restaurants):
            continue
        nearest = road_index.nearest(point)
        if nearest is not None and not details["street"] and point.distance(named_roads[nearest][0]) < 0.0011:
            details["nearStreet"] = named_roads[nearest][1]
        details["position"] = round_coordinates(point.coords[0])
        restaurants.append({key: value for key, value in details.items() if value})
    labels = [(geometry.representative_point(), name, kind) for geometry, kind, name in data.land
              if name and kind in {"water", "green"} and geometry.geom_type.endswith("Polygon")
              and geometry.area >= 0.000035]
    features = list(clipped_features(data.roads + [item for item in data.land if item[1] != "building"], extent))
    features.extend(clipped_features([item for item in data.land if item[1] == "building"], building_extent))
    features.append(feature(district.simplify(0.00002), kind="boundary"))
    seen = set()
    for point, name, kind in [*labels, *data.labels]:
        if name not in seen and extent.covers(point):
            features.append(feature(point, kind=kind, name=name))
            seen.add(name)
    if not restaurants or not features:
        raise ValueError("The resulting Xihu extract is empty")
    return {
        "timestamp": timestamp, "relationId": relation_id,
        "overview": overview, "bounds": [[extent.bounds[0], extent.bounds[1]], [extent.bounds[2], extent.bounds[3]]],
        "restaurants": restaurants,
        "basemap": {"type": "FeatureCollection", "features": features},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    reader = osmium.io.Reader(str(args.pbf))
    timestamp = reader.header().get("osmosis_replication_timestamp")
    reader.close()
    data = Zhejiang()
    data.apply_file(str(args.pbf), locations=True, idx="sparse_mem_array")
    snapshot = build_snapshot(data, timestamp)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(gzip.compress(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")).encode(), mtime=0))
    print(f'OSM {timestamp}, relation {snapshot["relationId"]}, '
          f'{len(snapshot["restaurants"])} restaurants, {len(snapshot["basemap"]["features"])} map features')


if __name__ == "__main__":
    main()
