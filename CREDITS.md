# Asset credits and notices

## Alpine terrain

The distant Matterhorn and Monte Rosa meshes use cropped and resampled Copernicus DEM GLO-30 elevations. The packed data is in `game/materials/alpine-dem.json`. To regenerate it, place the Copernicus `N45 E007` GLO-30 tile in `game/materials/valais-dem.tif` and run `python game/prepare-alpine-dem.py` with NumPy and Pillow installed. [Copernicus DEM access and citation terms](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

## Textures and artwork

The snow, cliff, masonry, timber, and slate textures are from Poly Haven and are distributed under [CC0](https://polyhaven.com/license). [Snow 02](https://polyhaven.com/a/snow_02) · [Cliff Side](https://polyhaven.com/a/cliff_side) · [Plaster Stone Wall 02](https://polyhaven.com/a/plaster_stone_wall_02) · [Raw Plank Wall](https://polyhaven.com/a/raw_plank_wall) · [Roof Slates 02](https://polyhaven.com/a/roof_slates_02)

The cover, menu art, panorama, and cloth texture were generated for Whitefall. The gameplay screenshots were captured from the game. Rider and equipment meshes were authored with Blender.

## Runtime dependencies

The offline HTML includes the notices for Three.js (MIT) and the bundled Barlow Condensed and DM Sans fonts (SIL Open Font License 1.1).
