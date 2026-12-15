import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import GuideLayout from "../../GuideLayout";

const title = "Cek Kepemilikan Saham Emiten BEI";
const description =
  "Cara mengecek pemegang saham emiten BEI, membaca persentase dan periode kepemilikan, serta menelusuri relasinya dengan contoh BBCA.";

export const metadata = pageMetadata("id", title, description, "ownership");

export default function ShareOwnershipGuide() {
  return (
    <GuideLayout locale="id" guide="ownership">
      <header className="space-y-4">
        <h1 className="text-3xl leading-tight font-bold md:text-4xl">
          {title}
        </h1>
        <p className="text-muted-foreground">
          Cek pemegang saham berdasarkan kode emiten, lalu baca jumlah lembar
          dan persentasenya untuk tanggal yang tercantum. IDX Stock Watch
          memetakan hubungan dalam publikasi kepemilikan yang diolah dari data
          Bursa Efek Indonesia (BEI).
        </p>
      </header>

      <section>
        <h2>Di mana data kepemilikan saham diterbitkan?</h2>
        <p>
          BEI memuat data dari Kustodian Sentral Efek Indonesia (KSEI), termasuk
          publikasi pemegang saham kategori di atas 1%. Pilih jenis laporan dan
          cocokkan tanggalnya dengan periode yang ingin diperiksa.{" "}
          <a href="https://www.idx.co.id/id/perusahaan-tercatat/data-kepemilikan-saham/">
            Buka data kepemilikan saham BEI
          </a>
          .
        </p>
      </section>

      <section className="rounded border border-border bg-muted/40 p-4 sm:p-6">
        <h2>Contoh BBCA per 30 November 2026</h2>
        <p>
          Pada publikasi yang diolah untuk periode tersebut, PT Dwimuria
          Investama Andalan tercatat memiliki <strong>54,94%</strong> saham BBCA
          atau <strong>67.729.950.000 lembar</strong>. Angka ini merujuk pada
          snapshot 30 November 2026, yang menghasilkan 6.872 relasi kepemilikan
          pada 943 emiten. Cek tanggal di grafik untuk melihat periode publikasi
          yang tersedia saat ini.
        </p>
        <p>
          <Link href="/?tab=network&node=BBCA">
            Buka grafik kepemilikan BBCA
          </Link>{" "}
          dan masuk untuk menjelajahi hubungan pemegang sahamnya.
        </p>
      </section>

      <section>
        <h2>Cara membaca arah panah dan tingkat relasi</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Cari nama pemegang saham atau kode emiten pada{" "}
            <Link href="/?tab=network">grafik kepemilikan saham</Link>.
          </li>
          <li>
            Ikuti panah dari pemegang saham menuju emiten yang dimiliki.
            Persentase pada garis berlaku untuk pasangan tersebut.
          </li>
          <li>
            Mulai dari tingkat relasi 1 untuk melihat hubungan langsung. Tingkat
            2 dan 3 membantu menelusuri sambungan melalui node lain. Satu jalur
            dapat terdiri dari beberapa kepemilikan dengan persentase berbeda
            pada setiap sambungan.
          </li>
        </ol>
      </section>

      <section>
        <h2>Batas cakupan data kepemilikan</h2>
        <p>
          Cakupan grafik mengikuti ambang dan periode publikasi sumber. Jika
          pemegang saham berada di bawah ambang publikasi, kepemilikannya bisa
          tidak muncul. Untuk mengonfirmasi perubahan pengendali atau pemilik
          manfaat, periksa juga laporan tahunan dan keterbukaan informasi resmi
          emiten.{" "}
          <Link href="/analisis-saham">
            Baca panduan analisis saham Indonesia
          </Link>
          .
        </p>
      </section>
    </GuideLayout>
  );
}
