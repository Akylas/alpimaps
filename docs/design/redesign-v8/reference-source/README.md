# reference-source

`tok.py` = the tokens (`T(platform, mode)`), `ds.py` = the component builders that draw the mockups as
HTML/CSS. The v8 overrides are at the end of `ds.py`: the later definitions replace the earlier
(`_btn7`, `_group7`, … are the v7 originals). Python, **not app code and not part of the build**.
Read it to get an exact value; do not port the CSS (glass shadows, gradients) to the app.
