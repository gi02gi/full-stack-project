$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$assetDir = Join-Path $root 'assets'
New-Item -ItemType Directory -Force -Path $assetDir | Out-Null

function C($hex) {
    [System.Drawing.ColorTranslator]::FromHtml($hex)
}

function Brush($hex) {
    New-Object System.Drawing.SolidBrush (C $hex)
}

function PenC($hex, $width = 1) {
    New-Object System.Drawing.Pen (C $hex), $width
}

function RoundedPath($x, $y, $w, $h, $r) {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $path.AddArc($x, $y, $d, $d, 180, 90)
    $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    $path
}

function FillRound($g, $brush, $x, $y, $w, $h, $r) {
    $p = RoundedPath $x $y $w $h $r
    $g.FillPath($brush, $p)
    $p.Dispose()
}

function StrokeRound($g, $pen, $x, $y, $w, $h, $r) {
    $p = RoundedPath $x $y $w $h $r
    $g.DrawPath($pen, $p)
    $p.Dispose()
}

function New-Image($w, $h, $from, $to) {
    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $rect = New-Object System.Drawing.Rectangle 0, 0, $w, $h
    $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, (C $from), (C $to), 90
    $g.FillRectangle($bg, $rect)
    $bg.Dispose()
    [PSCustomObject]@{ Bitmap = $bmp; Graphics = $g; Width = $w; Height = $h }
}

function Save-Image($img, $name) {
    $path = Join-Path $assetDir $name
    $img.Graphics.Dispose()
    $img.Bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $img.Bitmap.Dispose()
    Write-Host $path
}

function Draw-Tree($g, $x, $y, $scale) {
    $trunk = Brush '#594637'
    $leaf1 = Brush '#27624f'
    $leaf2 = Brush '#56a06d'
    $g.FillRectangle($trunk, $x - 5 * $scale, $y - 42 * $scale, 10 * $scale, 42 * $scale)
    $g.FillEllipse($leaf1, $x - 42 * $scale, $y - 90 * $scale, 84 * $scale, 70 * $scale)
    $g.FillEllipse($leaf2, $x - 28 * $scale, $y - 112 * $scale, 68 * $scale, 60 * $scale)
    $trunk.Dispose(); $leaf1.Dispose(); $leaf2.Dispose()
}

function Draw-Hero {
    $img = New-Image 1800 1050 '#e9f1f0' '#f6c7a6'
    $g = $img.Graphics

    $sun = Brush '#ffc76d'
    $g.FillEllipse($sun, 1390, 118, 170, 170)
    $sun.Dispose()

    $m1 = Brush '#9ab8af'
    $m2 = Brush '#6f9a8a'
    $g.FillPolygon($m1, @(
        [System.Drawing.Point]::new(0, 520), [System.Drawing.Point]::new(350, 330),
        [System.Drawing.Point]::new(690, 520), [System.Drawing.Point]::new(980, 280),
        [System.Drawing.Point]::new(1310, 520), [System.Drawing.Point]::new(1800, 365),
        [System.Drawing.Point]::new(1800, 1050), [System.Drawing.Point]::new(0, 1050)
    ))
    $g.FillPolygon($m2, @(
        [System.Drawing.Point]::new(0, 630), [System.Drawing.Point]::new(500, 420),
        [System.Drawing.Point]::new(880, 620), [System.Drawing.Point]::new(1320, 430),
        [System.Drawing.Point]::new(1800, 625), [System.Drawing.Point]::new(1800, 1050),
        [System.Drawing.Point]::new(0, 1050)
    ))
    $m1.Dispose(); $m2.Dispose()

    $ground = New-Object System.Drawing.Drawing2D.LinearGradientBrush ([System.Drawing.Rectangle]::new(0, 705, 1800, 345)), (C '#2a4b43'), (C '#18231f'), 90
    $g.FillRectangle($ground, 0, 705, 1800, 345)
    $ground.Dispose()

    $shadow = Brush '#14201d'
    FillRound $g $shadow 245 850 1250 65 34
    $shadow.Dispose()

    $body = Brush '#dfe4dc'
    $side = Brush '#aeb9b0'
    $glass = New-Object System.Drawing.Drawing2D.LinearGradientBrush ([System.Drawing.Rectangle]::new(472, 230, 856, 580)), (C '#315c68'), (C '#c3d4d1'), 35
    FillRound $g $body 455 260 860 550 22
    $g.FillPolygon($side, @(
        [System.Drawing.Point]::new(1315, 302), [System.Drawing.Point]::new(1518, 372),
        [System.Drawing.Point]::new(1518, 812), [System.Drawing.Point]::new(1315, 810)
    ))
    FillRound $g $glass 500 295 770 480 18
    $body.Dispose(); $side.Dispose(); $glass.Dispose()

    $terraceBrush = Brush '#f2ead9'
    $railPen = PenC '#315c68' 5
    for ($i = 0; $i -lt 5; $i++) {
        $y = 355 + $i * 80
        FillRound $g $terraceBrush 430 $y 930 22 11
        $g.DrawLine($railPen, 510, $y + 36, 1260, $y + 36)
        for ($x = 525; $x -lt 1260; $x += 82) {
            $g.DrawLine($railPen, $x, $y + 10, $x, $y + 48)
        }
    }
    $terraceBrush.Dispose(); $railPen.Dispose()

    $windowPen = PenC '#fff4cf' 2
    $warm = Brush '#ffd482'
    for ($r = 0; $r -lt 5; $r++) {
        for ($c = 0; $c -lt 8; $c++) {
            $x = 540 + $c * 88
            $y = 315 + $r * 80
            if (($r + $c) % 3 -eq 0) {
                FillRound $g $warm $x $y 46 42 6
            } else {
                StrokeRound $g $windowPen $x $y 46 42 6
            }
        }
    }
    $windowPen.Dispose(); $warm.Dispose()

    $door = Brush '#20373c'
    FillRound $g $door 816 682 140 132 12
    $door.Dispose()

    foreach ($t in @(@(228,846,1.55),@(342,835,1.2),@(1450,835,1.34),@(1580,850,1.72),@(1348,875,0.95))) {
        Draw-Tree $g $t[0] $t[1] $t[2]
    }

    $drive = Brush '#e8dfcf'
    $g.FillPolygon($drive, @(
        [System.Drawing.Point]::new(760, 820), [System.Drawing.Point]::new(1022, 820),
        [System.Drawing.Point]::new(1270, 1050), [System.Drawing.Point]::new(575, 1050)
    ))
    $drive.Dispose()

    Save-Image $img 'aura-hero.png'
}

function Draw-Facade {
    $img = New-Image 1200 760 '#eef5f2' '#d5e2dd'
    $g = $img.Graphics
    $hill = Brush '#85aa90'
    $g.FillPolygon($hill, @([System.Drawing.Point]::new(0,460),[System.Drawing.Point]::new(280,340),[System.Drawing.Point]::new(560,450),[System.Drawing.Point]::new(790,320),[System.Drawing.Point]::new(1200,455),[System.Drawing.Point]::new(1200,760),[System.Drawing.Point]::new(0,760)))
    $hill.Dispose()
    $base = Brush '#e6e0d2'
    $glass = Brush '#587985'
    FillRound $g $base 210 150 680 470 18
    $g.FillPolygon((Brush '#b9beb3'), @([System.Drawing.Point]::new(890,178),[System.Drawing.Point]::new(1015,225),[System.Drawing.Point]::new(1015,625),[System.Drawing.Point]::new(890,620)))
    for ($r=0; $r -lt 6; $r++) {
        for ($c=0; $c -lt 7; $c++) {
            $x = 255 + $c * 86
            $y = 192 + $r * 62
            FillRound $g $glass $x $y 54 36 5
        }
    }
    $accent = Brush '#c96f54'
    FillRound $g $accent 180 585 850 34 17
    $accent.Dispose()
    foreach ($t in @(@(120,640,1.4),@(1045,660,1.55),@(975,660,1.1),@(65,680,1.0))) { Draw-Tree $g $t[0] $t[1] $t[2] }
    $base.Dispose(); $glass.Dispose()
    Save-Image $img 'aura-facade.png'
}

function Draw-Lobby {
    $img = New-Image 1200 760 '#f4efe7' '#d7ebe4'
    $g = $img.Graphics
    $wall = Brush '#f4ede2'
    $g.FillRectangle($wall, 0, 0, 1200, 455)
    $wall.Dispose()
    $view = Brush '#b8d8d2'
    FillRound $g $view 80 70 440 290 18
    FillRound $g $view 680 70 360 290 18
    $view.Dispose()
    $floor = New-Object System.Drawing.Drawing2D.LinearGradientBrush ([System.Drawing.Rectangle]::new(0,455,1200,305)), (C '#d8c7aa'), (C '#8e7560'), 90
    $g.FillPolygon($floor, @([System.Drawing.Point]::new(0,455),[System.Drawing.Point]::new(1200,455),[System.Drawing.Point]::new(1200,760),[System.Drawing.Point]::new(0,760)))
    $floor.Dispose()
    $desk = Brush '#314f4a'
    FillRound $g $desk 610 445 360 126 18
    FillRound $g (Brush '#f1d38f') 638 472 306 28 14
    $desk.Dispose()
    $sofa = Brush '#c96f54'
    FillRound $g $sofa 142 500 410 115 32
    FillRound $g (Brush '#f3b08d') 185 450 132 86 24
    FillRound $g (Brush '#e8a476') 332 450 132 86 24
    $sofa.Dispose()
    $plant = Brush '#27624f'
    $pot = Brush '#b7654a'
    FillRound $g $pot 1010 585 70 72 18
    $g.FillEllipse($plant, 968, 460, 84, 150)
    $g.FillEllipse($plant, 1040, 435, 88, 170)
    $plant.Dispose(); $pot.Dispose()
    $lampPen = PenC '#44392e' 3
    $g.DrawLine($lampPen, 595, 0, 595, 110)
    $g.DrawLine($lampPen, 610, 0, 610, 110)
    $lamp = Brush '#f6bf5d'
    $g.FillEllipse($lamp, 555, 105, 95, 50)
    $lamp.Dispose(); $lampPen.Dispose()
    Save-Image $img 'aura-lobby.png'
}

function Draw-Courtyard {
    $img = New-Image 1200 760 '#eaf4ee' '#a8d2c5'
    $g = $img.Graphics
    $left = Brush '#dcd8cb'
    $right = Brush '#c9cfc8'
    $g.FillPolygon($left, @([System.Drawing.Point]::new(0,120),[System.Drawing.Point]::new(255,75),[System.Drawing.Point]::new(255,760),[System.Drawing.Point]::new(0,760)))
    $g.FillPolygon($right, @([System.Drawing.Point]::new(945,96),[System.Drawing.Point]::new(1200,146),[System.Drawing.Point]::new(1200,760),[System.Drawing.Point]::new(945,760)))
    $left.Dispose(); $right.Dispose()
    $grass = Brush '#4f8d62'
    $g.FillEllipse($grass, 210, 360, 780, 360)
    $grass.Dispose()
    $pool = New-Object System.Drawing.Drawing2D.LinearGradientBrush ([System.Drawing.Rectangle]::new(396,405,375,120)), (C '#63bcc1'), (C '#286f83'), 15
    FillRound $g $pool 396 405 375 120 40
    $pool.Dispose()
    $path = Brush '#eadcc7'
    $g.FillPolygon($path, @([System.Drawing.Point]::new(535,520),[System.Drawing.Point]::new(642,520),[System.Drawing.Point]::new(720,760),[System.Drawing.Point]::new(420,760)))
    $path.Dispose()
    foreach ($t in @(@(155,610,1.65),@(1040,625,1.35),@(880,655,1.1),@(310,660,1.0))) { Draw-Tree $g $t[0] $t[1] $t[2] }
    $bench = Brush '#c96f54'
    FillRound $g $bench 740 575 165 34 14
    $bench.Dispose()
    for ($i=0; $i -lt 6; $i++) {
        FillRound $g (Brush '#5d7e84') 55 (190 + $i*75) 76 44 4
        FillRound $g (Brush '#5d7e84') 1055 (210 + $i*75) 76 44 4
    }
    Save-Image $img 'aura-courtyard.png'
}

Draw-Hero
Draw-Facade
Draw-Lobby
Draw-Courtyard

$probe = Join-Path $assetDir '_probe.png'
if (Test-Path $probe) {
    Remove-Item -LiteralPath $probe
}
