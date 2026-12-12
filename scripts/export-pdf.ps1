param(
    [Parameter(Mandatory = $true)][string]$OutName,
    [Parameter(Mandatory = $true)][string[]]$Slides
)

Add-Type -AssemblyName System.Drawing

$root = "<PROJECT_DIR>"
$resultDir = Join-Path $root "RESULT"
$tmpDir = Join-Path $root "work\tmp-pdf"
New-Item -ItemType Directory -Force -Path $resultDir | Out-Null
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null

$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters(1)
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [int64]95)

$jpgList = @()
$i = 0
foreach ($slide in $Slides) {
    if (-not (Test-Path $slide)) { throw "Нет файла: $slide" }
    $i++
    $jpg = Join-Path $tmpDir ("page-{0:00}.jpg" -f $i)
    $img = [System.Drawing.Image]::FromFile($slide)
    $bmp = New-Object System.Drawing.Bitmap($img.Width, $img.Height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::White)
    $g.DrawImage($img, 0, 0, $img.Width, $img.Height)
    $g.Dispose()
    $bmp.Save($jpg, $enc, $params)
    $bmp.Dispose()
    $img.Dispose()
    $jpgList += $jpg
}
$params.Dispose()

$out = Join-Path $resultDir $OutName
if (Test-Path $out) {
    $stamp = Get-Date -Format "HHmmss"
    $out = Join-Path $resultDir ([System.IO.Path]::GetFileNameWithoutExtension($OutName) + "-" + $stamp + ".pdf")
    "Файл с таким именем уже был — сохраняю как: $(Split-Path $out -Leaf)"
}

$nodeScript = Join-Path $root "work\tools\make-pdf.js"
$args = @($nodeScript, $out) + $jpgList
& node @args
"Готово: $out"
