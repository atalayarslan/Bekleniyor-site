# Bekleniyor reklamsız akış: akış sunucusunu ve Cloudflare tünelini başlatır, tünelin adresini siteye
# bildirir (site yönetici hesabıyla açılınca adresi Firebase'e yazar). Pencere kapanınca ikisi de kapanır.
# Gerekenler (bir kez kuruldu): %USERPROFILE%\Bekleniyor-akis içinde venv (yt-dlp) ve cloudflared.exe

$ErrorActionPreference = "Stop"
$klasor = Join-Path $env:USERPROFILE "Bekleniyor-akis"
$env:BEKLENIYOR_ONBELLEK = Join-Path $klasor "onbellek"
$env:PYTHONIOENCODING = "utf-8"
# Sunucunun ve odadaki tarayıcıların olayları; sorun çıkınca neler olduğu buradan okunur (2 MB'lık 11 dosya döner)
$env:BEKLENIYOR_GUNLUK = Join-Path $klasor "gunluk\sunucu.log"
$gunluk = Join-Path $klasor "tunel.log"
$Host.UI.RawUI.WindowTitle = "Bekleniyor reklamsız akış"

Write-Host "Bekleniyor reklamsız akış başlatılıyor..." -ForegroundColor Cyan
$sunucu = $null
$tunel = $null

# Cloudflare adresi hemen verir ama alan adını bazen 5-25 dakika geç yayınlar (Aralık 2026 arızası, cloudflared #1835):
# o arada tünel "bağlı" görünür, adres açılmaz, site YouTube'a (reklama) döner. Yeni tünel almak sırayı baştan başlatır;
# bu yüzden aynı tünel açık tutulup beklenir. Doğrudan 1.1.1.1'e sorulur: Windows'a erken sorulursa "böyle bir ad yok"
# cevabını aklında tutar. 1.1.1.1'e hiç ulaşılamıyorsa adres çalışıyor sayılır.
function Test-TunelAdresi([string]$adres, $islem, [int]$saniye = 2400) {
    $ad = ([Uri]$adres).Host
    $cevapAlindi = $false
    $bas = Get-Date
    $sonDakika = 0
    while ($true) {
        try {
            $y = Invoke-RestMethod "https://1.1.1.1/dns-query?name=$ad&type=A" -Headers @{ accept = "application/dns-json" } -TimeoutSec 8
            if ($y -isnot [psobject] -or $null -eq $y.Status) { $y = [Text.Encoding]::UTF8.GetString([byte[]]$y) | ConvertFrom-Json }
            $cevapAlindi = $true
            if ($y.Status -eq 0 -and $y.Answer) { return $true }
        } catch { }
        $gecen = ((Get-Date) - $bas).TotalSeconds
        if (-not $cevapAlindi -and $gecen -ge 30) { return $true }
        if ($gecen -ge $saniye -or ($islem -and $islem.HasExited)) { return $false }
        $dakika = [int][Math]::Floor($gecen / 60)
        if ($dakika -gt $sonDakika) {
            if ($sonDakika -eq 0) { Write-Host "Cloudflare adresi geç açıyor (5-25 dakika sürebilir). Pencereyi kapatma, açılınca site kendiliğinden gelir." -ForegroundColor Yellow }
            Write-Host "  $dakika dakikadır bekleniyor..." -ForegroundColor DarkGray
            $sonDakika = $dakika
        }
        Start-Sleep -Seconds 5
    }
}

try {
    # Pencere çarpıyla kapatılınca sunucu ve tünel arkada çalışmaya devam ediyordu; yeni açılış eski tünelin kilitli
    # tuttuğu günlüğü silemeyip hata veriyordu. Önce önceki açılışlardan kalanlar kapatılır.
    $eskiler = Get-CimInstance Win32_Process | Where-Object {
        ($_.Name -eq "python.exe" -and $_.CommandLine -match "akis-sunucusu\\sunucu\.py") -or
        ($_.Name -eq "cloudflared.exe" -and $_.CommandLine -match "Bekleniyor-akis")
    }
    if ($eskiler) {
        Write-Host "Önceki açılıştan kalan akış kapatılıyor..." -ForegroundColor DarkGray
        foreach ($e in $eskiler) { Stop-Process -Id $e.ProcessId -Force -ErrorAction SilentlyContinue }
        Start-Sleep -Seconds 1
    }
    if (Test-Path $gunluk) { Remove-Item $gunluk -Force -ErrorAction SilentlyContinue }

    # Her açılışta yeni bir erişim anahtarı: sunucu sadece bu anahtarı taşıyan istekleri kabul eder. Site anahtarı
    # Firebase'de sadece Google hesabıyla girenlerin okuyabildiği yerde saklar.
    $bayt = New-Object byte[] 24
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bayt)
    $anahtar = [Convert]::ToBase64String($bayt).Replace("+", "-").Replace("/", "_").TrimEnd("=")
    $env:BEKLENIYOR_ANAHTAR = $anahtar

    $sunucu = Start-Process -FilePath (Join-Path $klasor "venv\Scripts\python.exe") `
        -ArgumentList @("-I", "-W", "ignore", "`"$PSScriptRoot\sunucu.py`"") -PassThru -WindowStyle Hidden
    # Hızlı tünel: hesap ve alan adı gerekmez, her açılışta yeni bir *.trycloudflare.com adresi verir.
    # Sadece 127.0.0.1:8790'daki akış sunucusunu dışarıya açar; bilgisayarda port açılmaz, ev IP'si gizli kalır.
    # Cloudflare bazen adresi vermiyor (yoğunluk, zaman aşımı) ve cloudflared hemen kapanıyor: aralıklarla yeniden
    # denenir. cloudflared kapanış hatasını günlük dosyasına değil ekrana yazdığı için o çıktı ayrıca saklanır.
    $hataGunlugu = Join-Path $klasor "tunel-hata.log"
    $ciktiGunlugu = Join-Path $klasor "tunel-cikti.log"
    $adres = $null
    $sonHata = ""
    $beklemeler = @(5, 15, 30, 60)
    for ($deneme = 1; $deneme -le 5 -and -not $adres; $deneme++) {
        if (Test-Path $gunluk) { Remove-Item $gunluk -Force -ErrorAction SilentlyContinue }
        $tunel = Start-Process -FilePath (Join-Path $klasor "cloudflared.exe") `
            -ArgumentList @("tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:8790", "--logfile", "`"$gunluk`"") `
            -RedirectStandardError $hataGunlugu -RedirectStandardOutput $ciktiGunlugu -PassThru -WindowStyle Hidden
        for ($i = 0; $i -lt 60 -and -not $adres; $i++) {
            Start-Sleep -Seconds 1
            if (Test-Path $gunluk) {
                # api.trycloudflare.com hata satırlarında geçer, tünelin adresi değildir
                $bulunan = Select-String -Path $gunluk -Pattern 'https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
                if ($bulunan) { $adres = $bulunan.Matches[0].Value }
            }
            if (-not $adres -and $tunel.HasExited) { break }
        }
        $yayinlanmadi = $false
        if ($adres) {
            Write-Host "Adres alındı, internetten açılıyor mu bakılıyor..." -ForegroundColor DarkGray
            if (Test-TunelAdresi $adres $tunel) { break }
            $adres = $null
            $yayinlanmadi = $true
        }
        if (-not $tunel.HasExited) { Stop-Process -Id $tunel.Id -Force -ErrorAction SilentlyContinue }
        Start-Sleep -Milliseconds 500
        $ciktilar = @($ciktiGunlugu, $hataGunlugu) | Where-Object { Test-Path $_ }
        if ($ciktilar) {
            $satir = Get-Content $ciktilar -Encoding UTF8 | Where-Object { $_ -match 'ERR|error|failed' } | Select-Object -Last 1
            if ($satir) { $sonHata = [string]$satir }
        }
        if ($yayinlanmadi) { $sonHata = "Adres verildi ama internetten açılmıyor" }
        if ($deneme -lt 5) {
            $sn = $beklemeler[$deneme - 1]
            Write-Host "Cloudflare çalışan bir adres vermedi ($deneme. deneme). $sn saniye sonra yeniden denenecek..." -ForegroundColor Yellow
            if ($sonHata) { Write-Host "  $sonHata" -ForegroundColor DarkGray }
            Start-Sleep -Seconds $sn
        }
    }
    if (-not $adres) {
        throw "Tünel 5 denemede açılamadı. Birkaç dakika sonra tekrar dene.`nCloudflare'in verdiği hata: $(if ($sonHata) { $sonHata } else { 'yok (cevap gelmedi)' })"
    }

    # Tünel hazır olana kadar birkaç saniye bekle, sonra siteyi adresle aç
    Start-Sleep -Seconds 4
    Start-Process ("https://atalayarslan.github.io/Bekleniyor-site/?akis=" + $adres + "&anahtar=" + $anahtar)

    Write-Host ""
    Write-Host "Açık: $adres" -ForegroundColor Green
    Write-Host "Tarayıcıda site açıldı; yönetici hesabınla girişliysen adres kaydedilir ve odalarda"
    Write-Host "şarkılar reklamsız çalar. Bu pencere açık kaldığı sürece akış sürer."
    Write-Host ""
    Read-Host "Kapatmak için Enter'a bas (ya da pencereyi kapat)"
}
catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    Read-Host "Kapatmak için Enter'a bas"
}
finally {
    foreach ($p in @($sunucu, $tunel)) { if ($p -and -not $p.HasExited) { Stop-Process -Id $p.Id -Force } }
}
