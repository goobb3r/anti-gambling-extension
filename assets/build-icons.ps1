# Rasterize the same geometry as steady.svg for Chromium's extension icons.
Add-Type -AssemblyName System.Drawing
foreach ($size in @(16, 32, 48, 128)) {
    $bitmap = [System.Drawing.Bitmap]::new($size, $size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.ScaleTransform(($size / 64.0), ($size / 64.0))
    $tile = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $tile.AddArc(0, 0, 36, 36, 180, 90)
    $tile.AddArc(28, 0, 36, 36, 270, 90)
    $tile.AddArc(28, 28, 36, 36, 0, 90)
    $tile.AddArc(0, 28, 36, 36, 90, 90)
    $tile.CloseFigure()
    $brush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#2E4738'))
    $graphics.FillPath($brush, $tile)
    $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $path.AddLine(44, 19, 29, 19)
    $path.AddBezier(29, 19, 15, 19, 15, 32, 29, 32)
    $path.AddLine(29, 32, 35, 32)
    $path.AddBezier(35, 32, 49, 32, 49, 45, 35, 45)
    $path.AddLine(35, 45, 20, 45)
    $pen = [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml('#F5F7EF'), 7)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $graphics.DrawPath($pen, $path)
    $bitmap.Save((Join-Path $PSScriptRoot "steady-$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $pen.Dispose(); $path.Dispose(); $brush.Dispose(); $tile.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}
