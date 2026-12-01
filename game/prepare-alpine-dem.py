"""Pack two 30 m Copernicus DEM crops used as distant mountain geometry."""

import base64
import json
from pathlib import Path

import numpy as np
from PIL import Image

directory = Path(__file__).parent / "materials"
with Image.open(directory / "valais-dem.tif") as geotiff:
    lon_origin, lat_origin = geotiff.tag_v2[33922][3:5]
    dx, dy = geotiff.tag_v2[33550][:2]
    assert geotiff.size == (3600, 3600) and geotiff.mode == "F"
    patches = {}
    for name, (west, south, east, north), size in [
        ("matterhorn", (7.559, 45.901, 7.739, 45.998), (220, 166)),
        ("monteRosa", (7.763, 45.867, 7.987, 45.992), (226, 173)),
    ]:
        window = (
            round((west - lon_origin) / dx), round((lat_origin - north) / dy),
            round((east - lon_origin) / dx), round((lat_origin - south) / dy),
        )
        crop = geotiff.crop(window).resize(size, Image.Resampling.BILINEAR)
        heights = np.rint(np.asarray(crop)).astype("<u2")
        assert 800 < heights.min() < 2500 and 4100 < heights.max() < 4600
        patches[name] = {"cols": size[0], "rows": size[1], "data": base64.b64encode(heights.tobytes()).decode()}
        print(f"{name}: {size[0]}×{size[1]} samples, {heights.min()}–{heights.max()} m")

(directory / "alpine-dem.json").write_text(json.dumps(patches, separators=(",", ":")), encoding="utf-8")
