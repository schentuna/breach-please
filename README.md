<p align="center"><img src="assets/banner.svg" alt="Breach Please: web projeleri için güvenlik review skill'i" width="100%"></p>

**Breach Please**, Claude için Türkçe bir güvenlik review skill'i. Web projeni tasarlarken, kodlarken veya yayına çıkarken inceler; bulduğu her sorunu yeri, kanıtı ve düzeltmesiyle yazar.

> **In English:** A Claude skill that reviews web projects for exploitable security issues, mapped to OWASP and CWE. Instructions are in Turkish; reports follow your language.

## Neden?

Uzun güvenlik listeleri asıl sorunu gizler. Bu skill her aday bulguya tek soru sorar:

**Kim, hangi girdiyle, neye ulaşır?** Cevabı yoksa rapora girmez.

## Kurulum

**Claude Code**

```bash
git clone https://github.com/schentuna/breach-please.git
mkdir -p ~/.claude/skills
cp -r breach-please/skills/breach-please ~/.claude/skills/
```

**Claude uygulaması:** `skills/breach-please` klasörünü zip'leyip skill olarak yükle.

## Kullanım

```text
Bu projeye security review yap
Bu API güvenli mi?
Yayına çıkmadan önce kontrol et
Supabase policy'lerimi incele
```

## Neye bakar?

| Alan | Örnek kontroller |
|---|---|
| Her projede | Sızmış anahtar, paketler, XSS, güvenlik başlıkları |
| API ve veritabanı | Yetki, SQL injection, SSRF, CSRF, webhook imzası |
| Supabase ve çok kiracılı yapı | RLS, policy, `service_role`, view'lar, kiracı izolasyonu |
| .NET ve Postgres | `FromSqlRaw`, dinamik `EXECUTE`, veritabanı rolü |
| Next.js | Server Action, `proxy.ts`, tarayıcıya giden veri, CSP |
| Ödeme ve iş kuralı | Tarayıcıdan gelen fiyat, çift kupon, atlanan adım |
| Yapay zekâ ve ajanlar | Prompt injection, araç yetkisi, maliyet sınırı |
| Hack'lenmiş siteden taşıma | Gizli spam, eski hesaplar, DNS |

Projede olmayan yüzeyi atlar. Statik siteye SQL injection uyarısı yazmaz.

## Örnek bulgu

```markdown
### [Yüksek] Bir kafe başka kafenin siparişlerini okuyabiliyor (A01, CWE-639)
- **Yer:** app/api/orders/[id]/route.ts:14
- **Ne olabilir:** Giriş yapmış bir kullanıcı URL'deki id'yi değiştirip
  başka işletmenin siparişini görür.
- **Kanıt:** Sorgu yalnızca `id` ile filtreliyor.
- **Düzeltme:** Sorguya oturumdan alınan `tenant_id` filtresini ekle.
```

Örnek kurgudur.

## Referanslar

[OWASP Top 10:2025](https://top10.owasp.org/2025/) · [ASVS 5.0.0](https://owasp.org/www-project-application-security-verification-standard/) · [WSTG](https://owasp.org/www-project-web-security-testing-guide/) · [API Security Top 10:2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) · [LLM Top 10 2026](https://genai.owasp.org/resource/owasp-genai-llm-top-10-2026/) · [CWE](https://cwe.mitre.org/)

## Sınırları

- Sızma testinin ya da resmi denetimin yerini tutmaz, uyumluluk belgesi vermez.
- Yalnızca kendi projende veya izin aldığın sistemlerde kullan.
- Proje yeni. Yanlış ya da eksik bir kontrol görürsen issue aç; gerçek anahtar veya müşteri verisi paylaşma.

OWASP ve MITRE ile bağlantılı değildir.

## Lisans

[MIT](LICENSE)
