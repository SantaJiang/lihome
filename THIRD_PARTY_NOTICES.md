# Third-Party Notices / 第三方许可

**Lihome（立家）** is a desktop edition of **floorplan-3d** and bundles the
third-party components listed below. Each component remains under its own
license; the copyright notices and permission notices are reproduced here and
are shipped with every build.

The application's own MIT license is in [`LICENSE`](LICENSE).

## floorplan-3d

- Copyright (c) 2026 wuyi
- Upstream: <https://github.com/wy51ai/floorplan-3d> (commit `730ec09`)
- License: MIT — see [the MIT License text](#mit-license) below.
- The original single-file baseline is preserved in `reference/index.html`
  with its own copy of the license in `reference/LICENSE`.

## three.js

- Copyright © 2010-2023 three.js authors
- Upstream: <https://threejs.org>
- License: MIT — see [the MIT License text](#mit-license) below.
- Bundled addons: `OrbitControls`, `PointerLockControls`,
  `RoomEnvironment`, `RoundedBoxGeometry`, `CSS2DRenderer`.

## Electron

- Copyright (c) Electron contributors
- Copyright (c) 2013-2020 GitHub Inc.
- Upstream: <https://www.electronjs.org>
- License: MIT — see [the MIT License text](#mit-license) below.
- The full Electron license is also shipped as `LICENSE.electron.txt`.

## Chromium, Node.js and ffmpeg

Electron embeds Chromium, Node.js and ffmpeg.

- Chromium: Copyright 2015 The Chromium Authors. All rights reserved.
  Chromium is distributed under the BSD 3-Clause License, reproduced below,
  together with a large set of third-party licenses.
- Node.js: Copyright Node.js contributors. MIT License; see
  [the MIT License text](#mit-license).
- ffmpeg: see the FFmpeg entries in `LICENSES.chromium.html`.

The complete bundled notice set is shipped with the application as
`LICENSES.chromium.html` (about 5 MB). Consult that file for the full list of
Chromium and ffmpeg components and their licenses.

```text
Copyright 2015 The Chromium Authors. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * Neither the name of Google Inc. nor the names of its
contributors may be used to endorse or promote products derived from
this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## electron-log

- Copyright (c) 2016 Alexey Prokhorov
- Upstream: <https://github.com/megahertz/electron-log>
- License: MIT — see [the MIT License text](#mit-license) below.

## Asset pack dependencies

- Ajv: Copyright (c) 2015–2021 Evgeny Poberezkin, MIT.
- fflate: Copyright (c) 2020 Arjun Barrett, MIT.
- glTF model loading uses the three.js `GLTFLoader` addon.
- IKEA is a trademark of Inter IKEA Systems B.V. Product references are used
  to identify original simplified geometry for floor planning.

## MIT License

The copyright notices for the MIT-licensed components are listed in the
sections above.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.