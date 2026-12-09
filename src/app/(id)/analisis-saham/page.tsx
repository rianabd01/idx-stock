import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import GuideLayout from "../../GuideLayout";

const title = "Cara Analisis Saham Indonesia";
const description =
  "Panduan riset saham BEI menggunakan laporan keuangan, keterbukaan informasi, dampak berita, dan struktur pemegang saham.";

export const metadata = pageMetadata("id", title, description, "analysis");

export default function StockAnalysisGuide() {
  return (
    <GuideLayout locale="id" guide="analysis">
      <header className="space-y-4">
        <h1 className="text-3xl leading-tight font-bold md:text-4xl">
          {title}
        </h1>
        <p className="text-muted-foreground">
          Mulai dari satu kode saham BEI. Pahami bisnis emitennya, baca laporan
          keuangan untuk melihat kinerja, dan periksa keterbukaan informasi
          untuk mencari tahu apa yang berubah. Catat periode dan sumber setiap
          angka agar kesimpulan bisa ditelusuri kembali.
        </p>
      </header>

      <section>
        <h2>1. Baca laporan keuangan dalam periode yang setara</h2>
        <p>
          Bandingkan pendapatan, laba, dan arus kas operasi dengan periode yang
          sama tahun sebelumnya. Cermati catatan laporan keuangan jika laba dan
          arus kas bergerak berbeda. Pada bisnis musiman, membandingkan kuartal
          yang berurutan bisa memberi gambaran yang berbeda dari perbandingan
          antartahun.
        </p>
        <p>
          Cari kode emiten, tahun buku, dan jenis laporan di{" "}
          <a href="https://www.idx.co.id/id/perusahaan-tercatat/laporan-keuangan-dan-tahunan/">
            Laporan Keuangan dan Tahunan BEI
          </a>
          .
        </p>
      </section>

      <section>
        <h2>2. Telusuri dampak berita ke bisnis emiten</h2>
        <p>
          Untuk berita seperti kontrak baru, lihat apakah nilai, jangka waktu,
          dan syarat kontrak sudah diumumkan. Dampaknya ke pendapatan bergantung
          pada kapan pekerjaan dilakukan dan bagaimana pendapatan diakui.
          Periksa{" "}
          <a href="https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi">
            dokumen keterbukaan informasi emiten di BEI
          </a>{" "}
          untuk mengonfirmasi detail berita.
        </p>
        <p>
          Di <Link href="/?tab=news">Berita &amp; Dampak</Link>, cari nama atau
          kode emiten. Klik ticker pada kartu berita untuk membaca alasan emiten
          tersebut dikaitkan dengan berita dan lihat klasifikasi sentimennya.
          Gunakan alasan itu sebagai petunjuk untuk memeriksa dokumen sumber.
        </p>
      </section>

      <section>
        <h2>3. Cek pemegang saham dan hubungan antaremiten</h2>
        <p>
          Struktur pemegang saham membantu menjawab siapa yang tercatat memiliki
          saham dan apakah pemegang yang sama muncul pada beberapa emiten. Saat
          membandingkan dua periode, periksa jumlah lembar sekaligus persentase
          kepemilikan. Persentase dapat berubah ketika total saham emiten
          berubah, misalnya setelah penerbitan saham baru.
        </p>
        <p>
          Lihat contoh dan batasan datanya di{" "}
          <Link href="/kepemilikan-saham">
            panduan cek kepemilikan saham emiten BEI
          </Link>
          .
        </p>
      </section>
    </GuideLayout>
  );
}
