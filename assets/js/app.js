/* ==========================================================================
 * app.js — antarmuka Warehouse AVA
 *
 * Diturunkan dari prototipe "aplikasi-gudang (2).html". Struktur render,
 * markup, dan tampilannya dipertahankan sama; yang berubah hanya sumber
 * datanya: dari variabel global menjadi endpoint API (lihat api.js).
 *
 * Pola render parsial prototipe DIPERTAHANKAN: saat memfilter, hanya wadah
 * hasil yang diganti, bukan seluruh #content — kalau seluruh #content
 * diganti, fokus kotak pencarian hilang setiap ketikan.
 * ========================================================================== */

/* ---------------------------------------------------------------- */
/* State                                                             */
/* ---------------------------------------------------------------- */
let tab = "dashboard";   // diselaraskan dengan hak akses saat init()

let dashFilters   = { q:"", kategori:"Semua", status:"semua", page:1 };
let masterFilters = { q:"", page:1 };
let trxFilters    = { masuk:{ q:"", dari:"", sampai:"", keterangan:"", packing:"", page:1 },
                      keluar:{ q:"", dari:"", sampai:"", keterangan:"", packing:"", page:1 } };

let kategoriOptions = [];
let editingMasterId = null;

let pdfImport = { status:"idle", header:null, rows:[], fileName:"", fileHash:"",
                  tanggal:"", packingOleh:"", cocok:{}, cocokSku:{}, duplikat:null };

if(window["pdfjsLib"]){
  pdfjsLib.GlobalWorkerOptions.workerSrc = "assets/vendor/pdf.worker.min.js";
}

/* ---------------------------------------------------------------- */
/* Helpers — sama seperti prototipe                                  */
/* ---------------------------------------------------------------- */
function todayISO(){
  // Pakai waktu lokal, bukan toISOString() yang berbasis UTC — di WIB
  // toISOString() sebelum jam 07:00 menghasilkan tanggal kemarin.
  const d = new Date();
  const p = n => String(n).padStart(2,"0");
  return d.getFullYear() + "-" + p(d.getMonth()+1) + "-" + p(d.getDate());
}
function fmtDate(iso){
  if(!iso) return "-";
  const d = new Date(iso+"T00:00:00");
  if(isNaN(d)) return iso;
  return d.toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric"});
}
function fmtNum(n){ return Number(n||0).toLocaleString("id-ID"); }
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function $(id){ return document.getElementById(id); }

function svgIcon(name){
  const icons = {
    search:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    alert:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    trash:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>',
    plus:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    edit:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>',
    check:'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>',
    x:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    naik:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"/></svg>',
    turun:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>',
    tukar:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    download:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  };
  return icons[name] || "";
}

function toast(msg, jenis){
  const w = $("toastWrap");
  const div = document.createElement("div");
  div.className = "toast" + (jenis === "err" ? " err" : "");
  div.textContent = msg;
  w.appendChild(div);
  setTimeout(()=> { if(div.parentNode) w.removeChild(div); }, jenis === "err" ? 4200 : 2200);
}

// Keadaan terakhir diingat supaya kegagalan bisa disebut dengan benar.
// Sebelumnya setiap galat berbunyi "Gagal menyimpan", termasuk saat yang
// gagal hanya memuat daftar — menyesatkan, karena tidak ada yang sedang
// disimpan dan tidak ada data yang hilang.
let statusTerakhir = "ok";

function setSaveStatus(state, pesan){
  const el = $("saveStatus");
  if(state === "saving" || state === "ok") statusTerakhir = state;
  if(!el) return;
  if(state === "saving") el.innerHTML = esc(pesan || "Menyimpan…");
  else if(state === "error"){
    const bawaan = statusTerakhir === "saving"
      ? "Gagal menyimpan — coba lagi."
      : "Gagal memuat — coba lagi.";
    el.innerHTML = esc(pesan || bawaan);
    statusTerakhir = "ok";
  }
  else el.innerHTML = svgIcon("check") + " Tersimpan di server";
}

/** Tampilkan galat API secara seragam, termasuk daftar detailnya. */
/**
 * Pesan galat tanpa kode yang menempel di belakangnya.
 *
 * Server menambahkan "Kode galat: XXXXXX" ke pesannya, dan layar menampilkan
 * kodenya lagi di baris tersendiri — jadi tertulis dua kali.
 */
function rapikanPesanGalat(e){
  return String(e.message || "Galat tidak diketahui").replace(/\s*Kode galat:\s*\w+\.?$/, "");
}

/**
 * Keterangan teknis sebuah galat, sebanyak yang boleh dilihat pemakainya.
 *
 * Kode basis datanya ditampilkan untuk siapa pun yang login: "42S02" atau
 * "3024" sudah cukup mengenali jenis kegagalannya, dan tidak menyebutkan nama
 * tabel, kolom, atau isi data. Pesan lengkapnya hanya dikirim server kepada
 * admin.
 */
function rincianGalat(e){
  let h = "";
  if(e.kodeGalat){
    h += '<br>Kode galat <span class="mono">' + esc(e.kodeGalat) + '</span>';
  }
  if(e.kodeSql || e.kodeDriver){
    h += ' · basis data <span class="mono">' + esc(e.kodeSql || "-")
       + (e.kodeDriver ? "/" + esc(e.kodeDriver) : "") + '</span>';
  }
  if(h) h += '.';
  if(e.teknis){
    h += '<br><br><b>Pesan server:</b> <span class="mono" style="font-size:11px">'
       + esc(e.teknis) + '</span>';
  }
  if(h) h += '<br>Tangkap layar bagian ini.';
  return h;
}

function tampilGalat(e){
  console.error(e);
  let pesan = e && e.message ? e.message : "Terjadi kesalahan.";
  if(e && e.detail && e.detail.length){
    pesan += " — " + e.detail.slice(0,3).join(" | ");
    if(e.detail.length > 3) pesan += " (+" + (e.detail.length-3) + " lainnya)";
  }
  toast(pesan, "err");
  // Tanpa pesan sendiri: setSaveStatus yang memutuskan kata-katanya dari
  // keadaan terakhir, jadi memuat dan menyimpan tidak tertukar.
  setSaveStatus("error");
}

/** Tunda pemanggilan agar tiap ketikan tidak langsung memanggil server. */
function debounce(fn, ms){
  let t = null;
  return function(){
    const args = arguments, self = this;
    clearTimeout(t);
    t = setTimeout(()=> fn.apply(self, args), ms || 300);
  };
}

/* ---------------------------------------------------------------- */
/* Dialog konfirmasi (audit F2)                                      */
/* ---------------------------------------------------------------- */
function konfirmasi(judul, pesan, labelYa){
  return new Promise(resolve => {
    const bg = document.createElement("div");
    bg.className = "modal-bg";
    bg.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true">'
      + '<h3>' + esc(judul) + '</h3>'
      + '<p>' + esc(pesan) + '</p>'
      + '<div class="modal-act">'
      + '<button type="button" class="btn ghost" data-act="batal">Batal</button>'
      + '<button type="button" class="btn danger-btn" data-act="ya">' + esc(labelYa || "Hapus") + '</button>'
      + '</div></div>';

    function tutup(hasil){
      document.removeEventListener("keydown", onKey);
      if(bg.parentNode) bg.parentNode.removeChild(bg);
      resolve(hasil);
    }
    function onKey(ev){ if(ev.key === "Escape") tutup(false); }

    bg.addEventListener("click", ev => {
      const act = ev.target.getAttribute && ev.target.getAttribute("data-act");
      if(act === "ya") tutup(true);
      else if(act === "batal" || ev.target === bg) tutup(false);
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(bg);
    const tombol = bg.querySelector('[data-act="ya"]');
    if(tombol) tombol.focus();
  });
}

/**
 * Dialog satu isian teks. Mengembalikan isinya, atau null bila dibatalkan.
 *
 * Dipakai menggantikan prompt() bawaan browser: dialog bawaan membekukan
 * seluruh halaman, tidak bisa ditata, dan tampil berbeda di tiap browser.
 */
function mintaTeks(judul, label, nilaiAwal, labelYa){
  return new Promise(resolve => {
    const bg = document.createElement("div");
    bg.className = "modal-bg";
    bg.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true">'
      + '<h3>' + esc(judul) + '</h3>'
      + '<label class="field-label" for="mintaTeksInput">' + esc(label) + '</label>'
      + '<input type="text" id="mintaTeksInput" maxlength="100" value="' + esc(nilaiAwal || "") + '">'
      + '<div class="modal-act">'
      + '<button type="button" class="btn ghost" data-act="batal">Batal</button>'
      + '<button type="button" class="btn" data-act="ya">' + esc(labelYa || "Lanjut") + '</button>'
      + '</div></div>';

    function tutup(hasil){
      document.removeEventListener("keydown", onKey);
      if(bg.parentNode) bg.parentNode.removeChild(bg);
      resolve(hasil);
    }
    function nilai(){
      const el = bg.querySelector("#mintaTeksInput");
      return el ? el.value : "";
    }
    function onKey(ev){
      if(ev.key === "Escape") tutup(null);
      if(ev.key === "Enter" && bg.contains(document.activeElement)) tutup(nilai());
    }

    bg.addEventListener("click", ev => {
      const act = ev.target.getAttribute && ev.target.getAttribute("data-act");
      if(act === "ya") tutup(nilai());
      else if(act === "batal" || ev.target === bg) tutup(null);
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(bg);
    const el = bg.querySelector("#mintaTeksInput");
    if(el){ el.focus(); el.select(); }
  });
}

/**
 * Modal isi bebas (bukan konfirmasi). Mengembalikan objek dengan .tutup()
 * dan .isi(html) supaya isinya bisa diganti setelah data tiba.
 */
function modalKonten(lebar){
  const bg = document.createElement("div");
  bg.className = "modal-bg";
  bg.innerHTML = '<div class="modal' + (lebar ? ' lebar' : '') + '" role="dialog" aria-modal="true"></div>';
  const kotak = bg.firstChild;

  function tutup(){
    document.removeEventListener("keydown", onKey);
    if(bg.parentNode) bg.parentNode.removeChild(bg);
  }
  function onKey(ev){ if(ev.key === "Escape") tutup(); }

  bg.addEventListener("click", ev => {
    if(ev.target === bg) tutup();
    const act = ev.target.closest && ev.target.closest('[data-act="tutup"]');
    if(act) tutup();
  });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(bg);

  return {
    tutup: tutup,
    isi: function(html){ kotak.innerHTML = html; },
    el: kotak
  };
}

/* ---------------------------------------------------------------- */
/* Popup riwayat transaksi per barang                                */
/* ---------------------------------------------------------------- */
let riwayatState = { masterId:0, jenis:"masuk", page:1, modal:null };

async function bukaRiwayat(masterId, jenis, nama){
  riwayatState = { masterId: masterId, jenis: jenis, page: 1, modal: modalKonten(true) };
  riwayatState.modal.isi(
    '<div class="modal-head"><h3>' + esc(nama || "Riwayat") + '</h3>'
    + '<button type="button" class="icon-btn" data-act="tutup" aria-label="Tutup">' + svgIcon("x") + '</button></div>'
    + '<div class="modal-kosong">Memuat riwayat…</div>'
  );
  await muatRiwayat();
}

function riwayatGoPage(p){
  riwayatState.page = p;
  muatRiwayat();
}

async function muatRiwayat(){
  const st = riwayatState;
  if(!st.modal) return;

  let d;
  try{
    d = await API.get("master/riwayat.php", {
      master_id: st.masterId, jenis: st.jenis, page: st.page
    });
  }catch(e){
    st.modal.isi(
      '<div class="modal-head"><h3>Gagal memuat</h3>'
      + '<button type="button" class="icon-btn" data-act="tutup" aria-label="Tutup">' + svgIcon("x") + '</button></div>'
      + '<p>' + esc(e.message || "Terjadi kesalahan.") + '</p>'
      + '<div class="modal-act"><button type="button" class="btn ghost" data-act="tutup">Tutup</button></div>'
    );
    return;
  }

  const isKel  = d.jenis === "keluar";
  const judul  = isKel ? "Riwayat barang keluar" : "Riwayat barang masuk";
  const tanda  = isKel ? "−" : "+";
  const kelas  = isKel ? "keluar" : "masuk";

  let html = '<div class="modal-head"><div>'
    + '<h3>' + esc(judul) + '</h3>'
    + '<div style="font-size:13.5px; font-weight:600; margin-top:2px;">' + esc(d.item.nama) + '</div>'
    + '</div>'
    + '<button type="button" class="icon-btn" data-act="tutup" aria-label="Tutup">' + svgIcon("x") + '</button>'
    + '</div>';

  html += '<div class="modal-sub">' + esc(d.item.sku || "-") + ' · ' + esc(d.item.barcode) + '</div>';

  html += '<div class="chip-row">'
    + '<span class="chip">Total ' + esc(isKel ? "keluar" : "masuk") + ': <b>' + tanda + fmtNum(d.total_jumlah) + '</b> pcs</span>'
    + '<span class="chip"><b>' + fmtNum(d.total) + '</b> catatan</span>'
    + '<span class="chip">Stok awal: <b>' + fmtNum(d.item.stok_awal) + '</b></span>'
    + (d.item.kategori ? '<span class="chip">' + esc(d.item.kategori) + '</span>' : '')
    + '</div>';

  if(d.per_keterangan && d.per_keterangan.length > 1){
    html += '<div class="chip-row">'
      + d.per_keterangan.map(k =>
          '<span class="chip">' + esc(k.keterangan) + ': <b>' + fmtNum(k.unit) + '</b> pcs (' + fmtNum(k.jml) + 'x)</span>'
        ).join("")
      + '</div>';
  }

  if(!d.rows.length){
    html += '<div class="modal-kosong">Belum ada catatan barang '
      + esc(isKel ? "keluar" : "masuk") + ' untuk barang ini.</div>';
  } else {
    const kolom = ["Tanggal", "Jumlah", "Keterangan"]
      .concat(isKel ? ["No. Pesanan", "Asal"] : [])
      .concat(["Dicatat oleh"]);

    html += '<div class="modal-scroll"><table><thead><tr>'
      + kolom.map((h,i)=>'<th'+(i===1?' class="num"':'')+'>'+esc(h)+'</th>').join("")
      + '</tr></thead><tbody>'
      + d.rows.map(r => {
          let asal = "Input manual";
          if(isKel && r.batch_id){
            asal = "Impor PDF" + (r.no_picking ? " · " + esc(r.no_picking) : (r.nama_file ? " · " + esc(r.nama_file) : ""));
          }
          return '<tr>'
            + '<td style="white-space:nowrap">' + fmtDate(r.tanggal) + '</td>'
            + '<td class="num" style="font-weight:700; color:var(--' + (isKel ? 'danger' : 'safe') + ')">'
              + tanda + fmtNum(r.jumlah) + '</td>'
            + '<td style="color:var(--slate)">' + esc(r.keterangan) + '</td>'
            + (isKel ? '<td class="mono" style="font-size:11.5px; color:var(--slate)">' + esc(r.no_pesanan || "-") + '</td>' : '')
            + (isKel ? '<td style="font-size:11.5px; color:var(--slate)">' + asal + '</td>' : '')
            + '<td style="font-size:11.5px; color:var(--slate)">' + esc(r.oleh || "-") + '</td>'
            + '</tr>';
        }).join("")
      + '</tbody></table></div>';

    if(d.total_pages > 1){
      html += '<div class="pagination" style="padding:10px 2px 0">'
        + '<span>halaman ' + d.page + ' dari ' + d.total_pages + '</span>'
        + '<span style="display:flex; gap:6px;">'
          + '<button class="btn ghost" ' + (d.page<=1?'disabled':'') + ' onclick="riwayatGoPage(' + (d.page-1) + ')">Sebelumnya</button>'
          + '<button class="btn ghost" ' + (d.page>=d.total_pages?'disabled':'') + ' onclick="riwayatGoPage(' + (d.page+1) + ')">Berikutnya</button>'
        + '</span></div>';
    }
  }

  html += '<div class="modal-act" style="margin-top:14px;">'
    + '<button type="button" class="btn ghost" data-act="tutup">Tutup</button>'
    + '</div>';

  riwayatState.modal.isi(html);
}

/* ---------------------------------------------------------------- */
/* Header / tabs                                                     */
/* ---------------------------------------------------------------- */
const TABS = [
  { id:"dashboard", label:"Dashboard stok", sub:"Ringkasan stok seluruh barang", grup:"Operasional",
    ikon:'<path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/>', isi:true },
  { id:"masuk", label:"Barang masuk", sub:"Catat dan telusuri barang yang diterima", grup:"Operasional",
    ikon:'<path d="M12 3v12"/><polyline points="7 10 12 15 17 10"/><path d="M3 17v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2"/>' },
  { id:"keluar", label:"Barang keluar", sub:"Impor picking list PDF atau catat manual", grup:"Operasional",
    ikon:'<path d="M12 21V9"/><polyline points="7 14 12 9 17 14"/><path d="M3 7V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2"/>' },
  { id:"riwayat", label:"Riwayat", sub:"Stok awal, masuk, keluar, dan akhir per barang", grup:"Operasional",
    ikon:'<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/>' },

  { id:"pertukaran", label:"Pertukaran barang", sub:"Produk yang ditukar saat meninjau impor PDF", grup:"Operasional",
    ikon:'<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>' },
  { id:"retur", label:"Retur", sub:"Barang kembali dari pembeli", grup:"Operasional",
    ikon:'<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>' },
  { id:"deadstok", label:"Barang deadstok", sub:"Barang ada di gudang tapi belum bisa dijual", grup:"Operasional",
    ikon:'<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>' },
  { id:"opname", label:"Laporan stok opname", sub:"Stok sistem dibanding hitungan fisik dan Accurate", grup:"Operasional",
    ikon:'<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>' },

  { id:"master", label:"Barang", sub:"Kelola katalog, barcode, dan ambang stok", grup:"Master",
    ikon:'<path d="M20.6 13.4L12 22l-9-9V4a1 1 0 0 1 1-1h9l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>' },
  { id:"kategori", label:"Kategori", sub:"Kelola daftar kategori barang", grup:"Master",
    ikon:'<path d="M3 6h18M3 12h18M3 18h18"/><circle cx="7" cy="6" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="17" cy="18" r="1.6" fill="currentColor" stroke="none"/>' },
  { id:"minimal", label:"Stok minimal", sub:"Setel ambang perlu order tiap barang", grup:"Master",
    ikon:'<path d="M3 17l6-6 4 4 7-7"/><path d="M3 21h18"/><circle cx="9" cy="11" r="1.4" fill="currentColor" stroke="none"/>' },
  { id:"ket_masuk", label:"Keterangan barang masuk", sub:"Isi dropdown Keterangan di menu Barang masuk", grup:"Master",
    ikon:'<path d="M12 3v12"/><polyline points="7 10 12 15 17 10"/><path d="M3 17v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2"/>' },
  { id:"ket_keluar", label:"Keterangan barang keluar", sub:"Isi dropdown Keterangan di menu Barang keluar", grup:"Master",
    ikon:'<path d="M12 21V9"/><polyline points="7 14 12 9 17 14"/><path d="M3 7V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2"/>' },
  { id:"ket_retur", label:"Keterangan retur", sub:"Isi dropdown Keterangan retur di menu Retur", grup:"Master",
    ikon:'<path d="M3 7v6h6"/><path d="M3.5 13a9 9 0 1 0 2.1-9.4L3 7"/>' },
  { id:"pengguna", label:"Pengguna", sub:"Kelola akun yang bisa masuk ke aplikasi", grup:"Master",
    adminSaja:true,
    ikon:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13A4 4 0 0 1 16 11"/>' },

  { id:"aktivitas", label:"Log aktivitas", sub:"Jejak siapa melakukan apa, lengkap dengan jamnya", grup:"Sistem",
    adminSaja:true,
    ikon:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>' },
];

/* --- Hak akses -----------------------------------------------------
 * Semua ini hanya merapikan tampilan. Pembatasan yang sebenarnya ada di
 * includes/izin.php: menyembunyikan menu dan tombol tidak menghentikan
 * siapa pun yang mengirim permintaan langsung ke endpoint-nya.
 * ------------------------------------------------------------------ */
function peranSaya(){
  return (window.APP_USER && window.APP_USER.role) || "operator";
}
function sayaAdmin(){ return peranSaya() === "admin"; }

/* --- Gudang aktif --------------------------------------------------
 * Gudang mana yang sedang dibuka disimpan di SESI, bukan di layar. Yang
 * ada di sini hanya salinan untuk ditampilkan; seluruh penyaringan terjadi
 * di server (includes/gudang.php). Layar tidak pernah mengirimkan nomor
 * gudang bersama permintaannya — kalau iya, satu permintaan yang lupa
 * membawanya akan dilayani dengan gudang bawaan, dan jawabannya tetap
 * tampak wajar.
 * ------------------------------------------------------------------ */
function gudangSaya(){
  const g = window.APP_USER && window.APP_USER.gudang;
  return g && g.id ? g : { id: 1, kode: "", nama: "Gudang" };
}

/**
 * Pindah gudang, lalu MUAT ULANG seluruh halaman.
 *
 * Bukan render ulang panel yang sedang terbuka. Aplikasi ini menyimpan
 * cukup banyak keadaan di luar panel — hasil impor PDF yang belum disimpan,
 * penyaring tiap layar, daftar yang sudah terambil — dan satu sisa dari
 * gudang sebelumnya yang lolos ke layar gudang baru adalah persis jenis
 * kekeliruan yang pemisahan ini dibuat untuk mencegah. Muat ulang penuh
 * membuang semuanya sekaligus, dan harganya satu detik.
 */
async function gantiGudang(id){
  const pilih = $("pilihGudang");
  const tujuan = Number(id);
  if (!tujuan || tujuan === gudangSaya().id) return;

  if (pilih) pilih.disabled = true;
  try{
    setSaveStatus("saving");
    await API.post("gudang/pilih.php", { gudang_id: tujuan });
    location.reload();
  }catch(e){
    if (pilih){
      pilih.disabled = false;
      // Kembalikan pilihannya: gudangnya TIDAK jadi berpindah, dan kotak
      // yang tetap menunjuk gudang tujuan akan berbohong soal isi layar.
      pilih.value = String(gudangSaya().id);
    }
    setSaveStatus("err");
    toast(e.message || "Gagal pindah gudang.", "err");
  }
}

/** Daftar menu yang boleh dibuka akun ini, dikirim server saat halaman dimuat. */
function aksesSaya(){
  const a = window.APP_USER && window.APP_USER.akses;
  return Array.isArray(a) ? a : [];
}
function bolehMenu(id){ return aksesSaya().indexOf(id) !== -1; }

/** Akun "Hanya baca" tidak boleh mengubah apa pun, di menu mana pun. */
function bolehTulis(){
  return !(window.APP_USER && window.APP_USER.boleh_tulis === false);
}

/**
 * Menghapus catatan, per menu.
 *
 * Dipisah dari bolehTulis() karena operator memang perlu mencatat dan
 * mengubah; yang tidak boleh hanya menghapus. Penghapusan menggeser stok
 * dan menghilangkan barisnya dari seluruh layar, jadi kekeliruannya baru
 * ketahuan saat stok opname.
 *
 * Haknya per menu, bukan sekaligus: boleh membatalkan catatan barang keluar
 * yang salah tidak berarti boleh menghapus master barang. Admin memilikinya
 * di mana saja karena perannya; selain itu server mengirim daftarnya.
 * Penegakannya di includes/izin.php — ini hanya merapikan tampilan.
 */
function hapusSaya(){
  const h = window.APP_USER && window.APP_USER.boleh_hapus;
  return Array.isArray(h) ? h : [];
}
function bolehHapus(menu){
  if(!bolehTulis()) return false;
  if(sayaAdmin())   return true;
  return !!menu && hapusSaya().indexOf(menu) !== -1;
}

/**
 * Mengubah catatan yang sudah tersimpan juga hanya untuk admin.
 *
 * Operator tetap boleh mencatat hal baru. Yang dicabut hanya menimpa
 * catatan lama: mengubah qty atau barangnya menggeser stok tanpa
 * meninggalkan jejak di daftar, jadi koreksi oleh petugas dilakukan dengan
 * mencatat baris baru. Pengisian hasil hitungan stok opname tidak termasuk —
 * itu memang pekerjaannya.
 */
function bolehUbahCatatan(){
  // Tetap admin saja. Menghapus baris yang salah meninggalkan jejak di log
  // dan penggantinya dicatat baru; menimpa qty pada baris lama menggeser
  // stok tanpa meninggalkan apa pun di daftar.
  return sayaAdmin() && bolehTulis();
}

/**
 * Perlu kolom aksi pada tabel? Hanya bila ada tombol yang akan mengisinya.
 *
 * Kolom ini dulu bergantung pada bolehTulis(). Sejak mengubah dan menghapus
 * dibatasi ke admin, operator yang boleh menulis tetap mendapat kolom itu —
 * kosong di setiap baris, seakan tombolnya gagal dimuat. Tabel barang masuk
 * dan keluar sudah memakai cara ini; master dan retur kini mengikut.
 */
function adaKolomAksi(menu){
  return bolehUbahCatatan() || bolehHapus(menu);
}

/** Menu yang boleh dilihat pengguna ini. */
function tabTerlihat(){
  return TABS.filter(t => bolehMenu(t.id));
}

/* --- Kerangka menu Master ------------------------------------------
 * Grup Master dulu memakan lima baris di sidebar. Sekarang jadi satu
 * baris, dan sub-halamannya pindah ke deretan tab di dalam halaman.
 * ------------------------------------------------------------------ */
const HUB_MASTER = {
  id: "master_hub",
  label: "Master",
  ikon: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/>'
};

/** Sub-halaman Master yang boleh dibuka akun ini. */
function subMaster(){
  return TABS.filter(t => t.grup === "Master" && bolehMenu(t.id));
}
function tabMilikMaster(id){
  const t = TABS.find(x => x.id === id);
  return !!(t && t.grup === "Master");
}

/**
 * Ke mana isi halaman digambar.
 *
 * Sub-halaman Master menulis ke dalam kerangka bertab bila kerangkanya
 * sedang terpasang, dan ke #content bila tidak. Menanyakannya ke DOM,
 * bukan menyimpan status sendiri, membuatnya selalu benar tanpa perlu
 * dibereskan saat berpindah menu.
 */
function wadahIsi(){
  return $("masterIsi") || $("content");
}

/** Jumlah kecil di sisi menu — diisi setelah dashboard dimuat. */
let navHitung = { perluOrder:0 };

function renderNav(){
  const nav = $("sisiNav");
  if(!nav) return;

  let html = "";
  let grupTerakhir = null;

  let masterSudah = false;

  tabTerlihat().forEach(t => {
    if(t.grup !== grupTerakhir){
      html += '<div class="nav-judul">' + esc(t.grup) + '</div>';
      grupTerakhir = t.grup;
    }

    // Seluruh grup Master diwakili satu tombol; sub-halamannya dipilih
    // lewat deretan tab di dalam halamannya.
    if(t.grup === "Master"){
      if(masterSudah) return;
      masterSudah = true;
      html += '<button type="button" class="nav-btn' + (tabMilikMaster(tab) ? ' aktif' : '') + '"'
        + ' data-tab="' + HUB_MASTER.id + '"' + (tabMilikMaster(tab) ? ' aria-current="page"' : '') + '>'
        + '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
        + ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + HUB_MASTER.ikon + '</svg>'
        + esc(HUB_MASTER.label) + '</button>';
      return;
    }
    // Ikon dashboard digambar dengan fill; sisanya dengan stroke.
    const gaya = t.id === "dashboard"
      ? ' fill="currentColor"'
      : ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

    let lencana = "";
    if(t.id === "dashboard" && navHitung.perluOrder > 0){
      lencana = '<span class="nav-jml perhatian">' + fmtNum(navHitung.perluOrder) + '</span>';
    }
    html += '<button type="button" class="nav-btn' + (tab===t.id ? ' aktif' : '') + '"'
      + ' data-tab="' + t.id + '"' + (tab===t.id ? ' aria-current="page"' : '') + '>'
      + '<svg width="17" height="17" viewBox="0 0 24 24"' + gaya + '>' + t.ikon + '</svg>'
      + esc(t.label) + lencana + '</button>';
  });

  nav.innerHTML = html;
}

function judulHalaman(){
  const t = TABS.find(x => x.id === tab);
  if(!t) return;
  // Di dalam Master, judulnya menyebut halamannya; deretan tab di bawahnya
  // yang menunjukkan di mana posisinya.
  const h = $("judulHalaman"), p = $("subJudulHalaman");
  if(h) h.textContent = t.label;
  if(p) p.textContent = t.sub;
  document.title = t.label + " — " + (window.APP_NAMA || "Warehouse AVA");
}

function switchTab(id){
  // Tombol Master di sidebar membuka sub-halaman pertama yang boleh dibuka.
  if(id === HUB_MASTER.id){
    const sub = subMaster();
    if(!sub.length) return;
    if(tabMilikMaster(tab)) return;   // sudah di dalam Master
    id = sub[0].id;
  }
  if(tab === id) return;
  if(!bolehMenu(id)) return;
  tab = id;
  renderNav();
  judulHalaman();
  renderContent();
  tutupSisi();
}

/* --- Sidebar di layar sempit --- */
function bukaSisi(){
  const s = $("sisi"), t = $("sisiTirai");
  if(s) s.classList.add("buka");
  if(t) t.hidden = false;
}
function tutupSisi(){
  const s = $("sisi"), t = $("sisiTirai");
  if(s) s.classList.remove("buka");
  if(t) t.hidden = true;
}

function paginationBar(total, page, totalPages, fnName){
  return '<div class="pagination">'
    + '<span>' + fmtNum(total) + ' data · halaman ' + page + ' dari ' + totalPages + '</span>'
    + '<span style="display:flex; gap:6px;">'
      + '<button class="btn ghost" ' + (page<=1?'disabled':'') + ' onclick="'+fnName+'('+(page-1)+')">Sebelumnya</button>'
      + '<button class="btn ghost" ' + (page>=totalPages?'disabled':'') + ' onclick="'+fnName+'('+(page+1)+')">Berikutnya</button>'
    + '</span></div>';
}

/** Kartu statistik. Angka diberi data-nilai supaya bisa dihitung naik. */
function statCard(o){
  const ikon = {
    sku:    '<path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/>',
    unit:   '<path d="M3 9h18M3 15h18"/><rect x="3" y="4" width="18" height="16" rx="2"/>',
    alert:  '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    kosong: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
    tag:    '<path d="M20.6 13.4L12 22l-9-9V4a1 1 0 0 1 1-1h9l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    trash:  '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/>'
  }[o.ikon] || "";

  return '<div class="stat-card' + (o.klik ? ' bisa-klik' : '') + '"'
    + (o.klik ? ' data-statklik="' + o.klik + '" tabindex="0" role="button"' : '')
    + '>'
    + '<div class="stat-atas">'
      + '<span class="stat-ikon ' + (o.nada || '') + '">'
        + '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ikon + '</svg>'
      + '</span>'
      + '<span class="stat-label">' + esc(o.label) + '</span>'
    + '</div>'
    + '<div class="stat-value' + (o.tone ? ' ' + o.tone : '') + '" data-nilai="' + o.nilai + '">0</div>'
    + (o.kaki ? '<div class="stat-kaki">' + esc(o.kaki) + '</div>' : '')
    + '</div>';
}

/* ---------------------------------------------------------------- */
/* Dashboard                                                          */
/* ---------------------------------------------------------------- */
let ringkasHari = 30;

function renderDashboard(){
  let html = "";
  html += '<div id="dashBanner"></div>';
  html += '<div class="stat-row" id="dashStats"></div>';

  // --- Panel visual ---
  html += '<div class="panel-grid dua masuk-tahap" style="--d:60ms">'
    + '<div class="panel">'
      + '<div class="panel-head"><div>'
        + '<h2>Pergerakan stok</h2>'
        + '<p>Unit masuk dan keluar per hari</p></div>'
        + '<div class="panel-aksi" id="segHari">'
          + [7,30,90].map(h => '<button type="button" class="seg-btn'+(h===ringkasHari?' aktif':'')+'" data-hari="'+h+'">'+h+'h</button>').join("")
        + '</div>'
      + '</div>'
      + '<div id="gPergerakan" class="panel-isi"><div class="g-kosong">Memuat…</div></div>'
    + '</div>'
    + '<div class="panel">'
      + '<div class="panel-head"><div>'
        + '<h2>Paling perlu diorder</h2>'
        + '<p>Diurutkan menurut kekurangan terhadap ambang</p></div></div>'
      + '<div id="gPerluOrder" class="panel-isi"><div class="g-kosong">Memuat…</div></div>'
    + '</div>'
  + '</div>';

  html += '<div class="panel-grid dua-rata masuk-tahap" style="--d:120ms">'
    + '<div class="panel">'
      + '<div class="panel-head"><div>'
        + '<h2>Status stok</h2>'
        + '<p>Sebaran seluruh SKU menurut ambang minimalnya</p></div></div>'
      + '<div id="gStatus" class="panel-isi"><div class="g-kosong">Memuat…</div></div>'
    + '</div>'
    + '<div class="panel">'
      + '<div class="panel-head"><div>'
        + '<h2>Stok per kategori</h2>'
        + '<p>Klik untuk menyaring tabel di bawah</p></div></div>'
      + '<div id="gKategori" class="panel-isi"><div class="g-kosong">Memuat…</div></div>'
    + '</div>'
  + '</div>';

  html += '<div class="toolbar">'
    + '<div class="search-wrap">' + svgIcon("search") + '<input type="text" id="dashSearch" placeholder="Cari nama, SKU, atau barcode…" oninput="onDashSearchInput()"></div>'
    + '<select id="dashKategori" onchange="onDashFilterChange()"><option value="Semua">Semua kategori</option></select>'
    + '<select id="dashStatus" onchange="onDashFilterChange()">'
      + '<option value="semua">Semua status</option>'
      + '<option value="kritis">Perlu order</option>'
      + '<option value="rendah">Menipis</option>'
      + '<option value="aman">Aman</option>'
      + '<option value="belum_diatur">Belum diatur</option>'
    + '</select>'
    + '<a class="btn ghost" id="dashExport" href="api/export/pdf.php?jenis=dashboard">' + svgIcon("download") + 'Unduh PDF</a>'
    + '</div>';
  html += '<div id="dashResults" class="masuk-tahap" style="--d:180ms"></div>';
  $("content").innerHTML = html;
  $("dashSearch").value = dashFilters.q;
  $("dashStatus").value = dashFilters.status;

  const seg = $("segHari");
  if(seg){
    seg.addEventListener("click", function(e){
      const b = e.target.closest("[data-hari]");
      if(!b) return;
      ringkasHari = Number(b.getAttribute("data-hari"));
      seg.querySelectorAll(".seg-btn").forEach(x =>
        x.classList.toggle("aktif", Number(x.getAttribute("data-hari")) === ringkasHari));
      muatRingkas();
    });
  }

  refreshDashboard();
  muatRingkas();
}

/** Muat data panel visual (grafik, perlu order). Terpisah dari tabel
 *  supaya memfilter tabel tidak ikut menggambar ulang grafik. */
async function muatRingkas(){
  let d;
  try{
    d = await API.get("dashboard/ringkas.php", { hari: ringkasHari });
  }catch(e){
    console.error(e);
    return;
  }
  if(tab !== "dashboard") return;

  const gs = $("gStatus");
  if(gs) Grafik.statusBar(gs, d.status);

  const gk = $("gKategori");
  if(gk) Grafik.kategoriBar(gk, d.kategori, {
    onPilih: function(kat){
      dashFilters.kategori = kat;
      dashFilters.page = 1;
      const sel = $("dashKategori");
      if(sel) sel.value = kat;
      refreshDashboard();
      const hasil = $("dashResults");
      if(hasil) hasil.scrollIntoView({ behavior:"smooth", block:"start" });
      toast("Disaring: kategori " + kat);
    }
  });

  const gp = $("gPergerakan");
  if(gp) Grafik.pergerakanArea(gp, d.pergerakan, d.ada_pergerakan);

  const go = $("gPerluOrder");
  if(go) renderPerluOrder(go, d.perlu_order);
}

function renderPerluOrder(wadah, baris){
  if(!baris || !baris.length){
    wadah.innerHTML = '<div class="g-kosong g-kosong-ajak">'
      + '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">'
      + '<polyline points="20 6 9 17 4 12"/></svg>'
      + '<b>Tidak ada yang perlu diorder</b>'
      + '<span>Semua barang yang ambangnya sudah diatur masih di atas batas minimal.</span></div>';
    return;
  }
  wadah.innerHTML = '<div class="order-list">' + baris.map((b, i) =>
    '<div class="order-item">'
    + '<span class="order-rank">' + (i+1) + '</span>'
    + '<span class="order-teks">'
      + '<span class="order-nama">' + esc(b.nama) + '</span>'
      + '<span class="order-sub">' + esc(b.barcode) + ' · sisa ' + fmtNum(b.stok_akhir)
        + ' dari min ' + fmtNum(b.stok_minimal) + '</span>'
    + '</span>'
    + '<span class="order-angka">'
      + '<span class="order-kurang">' + fmtNum(b.kurang) + '</span>'
      + '<span class="order-kurang-lbl">kurang</span>'
    + '</span>'
    + '</div>'
  ).join("") + '</div>';
}

const onDashSearchInput = debounce(function(){
  dashFilters.q = $("dashSearch").value;
  dashFilters.page = 1;
  refreshDashboard();
}, 300);

function onDashFilterChange(){
  dashFilters.q = $("dashSearch").value;
  dashFilters.kategori = $("dashKategori").value;
  dashFilters.status = $("dashStatus").value;
  dashFilters.page = 1;
  refreshDashboard();
}
function dashGoPage(p){ dashFilters.page = p; refreshDashboard(); }
function setDashStatusFilter(){
  dashFilters.status = dashFilters.status === "kritis" ? "semua" : "kritis";
  dashFilters.page = 1;
  const sel = $("dashStatus");
  if(sel) sel.value = dashFilters.status;
  refreshDashboard();
}

/**
 * Sel angka MASUK / KELUAR yang bisa diklik untuk membuka riwayatnya.
 * Nama barang diselipkan lewat atribut data-, bukan diinterpolasi ke dalam
 * string JavaScript di atribut onclick — nama barang mengandung tanda kutip
 * dan karakter lain yang akan memecah atribut bila ditempel begitu saja.
 */
function selRiwayat(s, jenis){
  const nilai = jenis === "masuk" ? s.masuk_total : s.keluar_total;
  const tanda = jenis === "masuk" ? "+" : "-";
  const teks  = tanda + fmtNum(nilai);
  const judul = jenis === "masuk"
    ? "Lihat riwayat barang masuk untuk " + s.nama
    : "Lihat riwayat barang keluar untuk " + s.nama;
  return '<button type="button" class="num-link" data-riwayat="' + jenis + '"'
    + ' data-id="' + s.id + '" data-nama="' + esc(s.nama) + '"'
    + ' title="' + esc(judul) + '">' + teks + '</button>';
}

async function refreshDashboard(){
  const hasil = $("dashResults");
  if(hasil && !hasil.innerHTML) hasil.innerHTML = '<div class="info-box">Memuat…</div>';

  let data;
  try{
    data = await API.dashboard({
      q: dashFilters.q, kategori: dashFilters.kategori,
      status: dashFilters.status, page: dashFilters.page
    });
  }catch(e){
    /* Pemuatan gagal: tabelnya DIKOSONGKAN, bukan dibiarkan memuat hasil
     * penyaring sebelumnya.
     *
     * Dulu barisnya dibiarkan apa adanya. Yang terlihat di layar: penyaring
     * sudah berganti ke "Menipis", tapi tabel masih menampilkan isi penyaring
     * yang lama — dan itu terbaca sebagai "penyaringnya salah", padahal
     * permintaannya yang gagal. Toast galatnya sendiri hilang dalam beberapa
     * detik, jadi yang tertinggal hanya kesan tabel yang ngawur. */
    tampilGalat(e);
    if(hasil){
      hasil.innerHTML = '<div class="warn-box"><b>Data tidak bisa dimuat, '
        + 'jadi tabel di bawah dikosongkan</b> — yang tadi tampil bukan hasil '
        + 'penyaring ini.<br>' + esc(rapikanPesanGalat(e)) + rincianGalat(e)
        + '</div>';
    }
    return;
  }

  const r = data.ringkasan;

  // Dropdown kategori diisi dari data server.
  //
  // Pembandingnya isi elemen itu sendiri, bukan salinan di kategoriOptions:
  // pindah tab lalu kembali menggambar ulang toolbar dari nol, sehingga
  // select-nya kosong lagi sementara salinannya masih penuh — dan penyaring
  // kategorinya hilang sampai halaman dimuat ulang.
  const selKat = $("dashKategori");
  if(selKat && Array.isArray(data.kategori)){
    kategoriOptions = data.kategori;
    const isi = '<option value="Semua">Semua kategori</option>'
      + kategoriOptions.map(k => '<option value="' + esc(k) + '">' + esc(k) + '</option>').join("");
    if(selKat.innerHTML !== isi){
      selKat.innerHTML = isi;
      selKat.value = dashFilters.kategori || "Semua";
    }
  }

  const stats = $("dashStats");
  if(stats){
    stats.innerHTML =
        statCard({ label:"Total SKU", nilai:r.total_sku, ikon:"sku", nada:"biru",
                   kaki:fmtNum(r.jml_kategori) + " kategori" })
      + statCard({ label:"Total stok akhir", nilai:r.total_stok, ikon:"unit", nada:"biru",
                   kaki:"unit di gudang" })
      + statCard({ label:"Perlu order", nilai:r.perlu_order, ikon:"alert",
                   nada:r.perlu_order ? "danger" : "safe",
                   tone:r.perlu_order ? "danger" : "safe",
                   kaki:fmtNum(r.kritis) + " kritis · " + fmtNum(r.rendah) + " menipis",
                   klik:"kritis" })
      + statCard({ label:"Belum diatur", nilai:r.belum_diatur, ikon:"kosong", nada:"",
                   tone:"muted", kaki:"ambang minimal masih 0", klik:"belum_diatur" });

    // Angka menghitung naik, bukan langsung muncul — mengarahkan mata ke
    // besaran yang berubah setiap kali data dimuat ulang.
    stats.querySelectorAll(".stat-value[data-nilai]").forEach(n =>
      Grafik.angkaNaik(n, Number(n.getAttribute("data-nilai"))));
  }

  // Tautan unduh mengikuti penyaringan yang sedang aktif, supaya yang
  // tercetak sama persis dengan yang sedang dilihat di layar.
  const unduh = $("dashExport");
  if(unduh){
    unduh.href = "api/export/pdf.php?jenis=dashboard"
      + "&q=" + encodeURIComponent(dashFilters.q)
      + "&kategori=" + encodeURIComponent(dashFilters.kategori)
      + "&status=" + encodeURIComponent(dashFilters.status);
  }

  // Lencana jumlah di menu sisi.
  if(navHitung.perluOrder !== r.perlu_order){
    navHitung.perluOrder = r.perlu_order;
    renderNav();
  }

  const bannerEl = $("dashBanner");
  if(bannerEl){
    bannerEl.innerHTML = r.perlu_order ? (
      '<button class="banner-alert" onclick="setDashStatusFilter()">' + svgIcon("alert")
      + '<span>' + r.perlu_order + ' item stoknya di bawah atau mendekati batas minimal — perlu segera diorder.</span></button>'
    ) : "";
  }

  let rows = data.rows.map(s => {
    const denom = Math.max(s.stok_minimal*2, s.stok_akhir, 1);
    const pct = Math.min(100, Math.max(0, (s.stok_akhir/denom)*100));
    const markPct = Math.min(100, (s.stok_minimal/denom)*100);
    const color = s.status==="kritis" ? "var(--danger)" : (s.status==="rendah" ? "var(--amber)" : (s.status==="aman" ? "var(--safe)" : "var(--lineStrong)"));
    const labelStatus = s.status==="kritis" ? "Perlu order"
                      : s.status==="rendah" ? "Menipis"
                      : s.status==="aman"   ? "Aman" : "Belum diatur";
    return '<tr>'
      + '<td><div class="item-name">'+esc(s.nama)+'</div><div class="item-sub">'+esc(s.sku||"-")+' · '+esc(s.barcode)
        + (s.barcode_asli===0 ? '<span class="flag-gen">BARCODE SEMENTARA</span>' : '') + '</div></td>'
      + '<td>'+esc(s.kategori||'-')+'</td>'
      + '<td class="num">'+fmtNum(s.stok_awal)+'</td>'
      + '<td class="num" style="color:var(--safe)">'   + selRiwayat(s, "masuk")  + '</td>'
      + '<td class="num" style="color:var(--danger)">' + selRiwayat(s, "keluar") + '</td>'
      + '<td class="num"><div class="stok-akhir-num">'+fmtNum(s.stok_akhir)+'</div><div class="gauge"><div class="gauge-fill" style="width:'+pct+'%; background:'+color+'"></div><div class="gauge-mark" style="left:'+markPct+'%"></div></div></td>'
      + '<td class="num">'+fmtNum(s.stok_minimal)+'</td>'
      + '<td class="num"><span class="badge '+s.status+'">'+(s.status==="kritis"?svgIcon("alert"):"")+labelStatus+'</span></td>'
      + '</tr>';
  }).join("");
  if(data.rows.length===0) rows = '<tr class="empty-row"><td colspan="8">Tidak ada barang yang cocok dengan pencarian.</td></tr>';

  hasil.innerHTML =
    '<div class="table-card"><table style="min-width:820px"><thead><tr>'
    + ["Barang","Kategori","Awal","Masuk","Keluar","Akhir","Min.","Status"].map((h,i)=>'<th'+(i>=2&&i<=6?' class="num"':'')+'>'+h+'</th>').join("")
    + '</tr></thead><tbody>' + rows + '</tbody></table>'
    + paginationBar(data.total, data.page, data.total_pages, "dashGoPage")
    + '</div>';
}

/* ---------------------------------------------------------------- */
/* Transaksi (Barang Masuk / Keluar)                                 */
/* ---------------------------------------------------------------- */
// Disuntikkan index.php dari config/config.php — satu sumber kebenaran.
// Nilai cadangan hanya dipakai bila halaman dibuka tanpa suntikan server.
const KET_MASUK  = window.KET_MASUK  || ["Barang Baru","Restock","Retur Masuk","Lainnya"];
const KET_KELUAR = window.KET_KELUAR || ["Pesanan MP","Retur","Rusak / Reject","Deadstok Dibuang","Lainnya"];
/* Keterangan barang keluar yang dipakai sistem saat deadstok dibuang. Satu
 * nama yang sama dipegang server dan layar; cadangannya hanya supaya layar
 * tidak pecah bila index.php yang termuat masih versi lama dari cache. */
const KET_DEADSTOK_BUANG = window.KET_DEADSTOK_BUANG || "Deadstok Dibuang";

function renderTransaksiTab(kind){
  const ketOptions = kind==="masuk" ? KET_MASUK : KET_KELUAR;
  const accent = kind==="masuk" ? "safe" : "danger-btn";
  const label = kind==="masuk" ? "Catat barang masuk" : "Catat barang keluar";

  const bisaTulis = bolehTulis();

  let html = "";
  if(!bisaTulis){
    html += '<div class="info-box">Akun ini hanya bisa melihat. Pencatatan dan '
      + 'penghapusan dimatikan.</div>';
  } else if(!bolehHapus(kind)){
    html += '<div class="info-box">Menghapus catatan hanya bisa dilakukan akun yang '
      + 'diberi hak hapus untuk menu ini, '
      + 'karena penghapusan ikut menggeser stok. Salah catat? Catat koreksinya, '
      + 'atau minta admin menghapusnya.</div>';
  }
  if(kind === "keluar" && bisaTulis){
    html += '<div class="pdf-import-card" id="pdfImportCard">'
      + '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">'
      + '<div><div style="font-weight:700; font-size:15px;">Impor dari PDF Picking List</div>'
      + '<div style="font-size:12.5px; color:var(--slate); max-width:520px;">Upload PDF picking list dari sistem pesanan. Sistem akan membaca datanya dulu untuk dicek admin gudang — bila sudah sesuai, tekan Konfirmasi untuk menyimpannya sebagai barang keluar.</div></div>'
      + '<label class="file-btn">' + svgIcon("plus") + 'Pilih file PDF'
      + '<input type="file" accept="application/pdf,.pdf" id="pdfFileInput" style="display:none" onchange="handlePdfUpload(event)"></label>'
      + '</div>'
      + '<div id="pdfImportStatus"></div>'
      + '<div id="pdfGalatImpor"></div>'
      + '<div id="pdfReviewArea"></div>'
      + '</div>'
      + '<div style="font-size:11.5px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:var(--slate); margin:4px 0 10px;">Atau input manual</div>';
  }

  if(bisaTulis){
  html += '<form class="form-card" onsubmit="submitTransaksi(event,\''+kind+'\')">';
  html += '<div class="form-grid">';
  html += '<div><label class="field-label">Tanggal</label><input type="date" id="'+kind+'Tanggal" value="'+todayISO()+'"></div>';
  html += '<div class="span2 picker-wrap"><label class="field-label">Cari barang (nama / barcode)</label>'
    + '<input type="text" id="'+kind+'Picker" placeholder="Ketik nama atau barcode…" autocomplete="off" oninput="onPickerInput(\''+kind+'\')" onfocus="onPickerInput(\''+kind+'\')">'
    + '<div id="'+kind+'PickerList" class="picker-list" style="display:none"></div></div>';
  html += '<div><label class="field-label">Kode barcode</label><input type="text" id="'+kind+'Barcode" class="mono" placeholder="Contoh: 12132522"></div>';
  html += '<div><label class="field-label">Nama barang</label><input type="text" id="'+kind+'Nama" placeholder="Nama barang"></div>';
  html += '<div><label class="field-label">Jumlah</label><input type="number" min="1" id="'+kind+'Jumlah" placeholder="0"></div>';
  if(kind === "keluar"){
    html += '<div><label class="field-label">No. Pesanan</label><input type="text" id="keluarNoPesanan" placeholder="Opsional"></div>';
    /* Siapa yang mem-packing. Kolom user_id sudah mencatat siapa yang MENGETIK
     * barisnya, dan itu pertanyaan yang berbeda: yang mengetik biasanya admin
     * gudang, yang mem-packing orang lain. Ketika sebuah paket sampai kurang
     * isi, yang perlu ditanyai orang yang memasukkan barangnya ke kardus.
     * Nama terakhir diingat, karena satu orang biasanya mem-packing berturut-
     * turut dan mengetiknya ulang tiap baris hanya akan dilewati. */
    html += '<div><label class="field-label" for="keluarPacking">Di-packing oleh</label>'
      + '<input type="text" id="keluarPacking" maxlength="100" placeholder="Nama pem-packing"'
      + ' value="' + esc(ingatPacking()) + '"></div>';
  }
  html += '<div><label class="field-label">Keterangan</label><select id="'+kind+'Ket">' + ketOptions.map(k=>'<option>'+esc(k)+'</option>').join("") + '</select></div>';
  html += '</div>';

  /* Pertukaran barang pada pencatatan manual.
   *
   * Impor picking list sudah mencatat pertukaran sejak dulu; pencatatan
   * manual belum, padahal kejadiannya sama — yang dipesan satu barang, yang
   * dikirim barang lain karena yang asli kosong. Bagiannya disembunyikan
   * sampai dicentang, supaya form sehari-hari tidak jadi panjang. */
  if(kind === "keluar"){
    html += '<label class="pilih-baris" style="margin:2px 0 10px; display:flex; gap:8px; align-items:flex-start;">'
      + '<input type="checkbox" id="keluarAdaTukar" onchange="toggleTukarKeluar()" style="margin-top:3px">'
      + '<span><b>Barang ini menggantikan barang lain</b>'
      + '<div style="font-size:11.5px; color:var(--slate)">Yang dipesan kosong, jadi dikirim barang di atas. '
      + 'Penggantiannya ikut tercatat di menu Pertukaran barang.</div></span></label>'
      + '<div id="keluarTukarKotak" style="display:none">'
      + '<div class="form-grid">'
      + '<div class="span2 picker-wrap"><label class="field-label">Barang yang diminta</label>'
        + '<input type="text" id="keluarTukarPicker" placeholder="Ketik nama atau barcode barang yang dipesan…" autocomplete="off"'
        + ' oninput="onPickerTukar()" onfocus="onPickerTukar()">'
        + '<div id="keluarTukarPickerList" class="picker-list" style="display:none"></div></div>'
      + '<div><label class="field-label">Barcode yang diminta</label>'
        + '<input type="text" id="keluarTukarBarcode" class="mono" placeholder="Contoh: 12132522"></div>'
      + '<div><label class="field-label">Nama yang diminta</label>'
        + '<input type="text" id="keluarTukarNama" placeholder="Terisi sendiri bila barangnya dikenal"></div>'
      + '</div></div>';
  }

  html += '<button type="submit" class="btn ' + accent + '" id="'+kind+'Submit">' + svgIcon("plus") + label + '</button>';
  html += '</form>';
  }

  html += '<div class="toolbar">'
    + '<div class="search-wrap">' + svgIcon("search") + '<input type="text" id="'+kind+'Cari" placeholder="Cari nama, SKU, barcode' + (kind==="keluar"?", no. pesanan":"") + '…" oninput="onTrxSearchInput(\''+kind+'\')"></div>'
    + '<select id="'+kind+'FKet" onchange="onTrxFilterChange(\''+kind+'\')">'
      + '<option value="">Semua keterangan</option></select>'
    + (kind === "keluar"
        ? '<select id="keluarFPacking" onchange="onTrxFilterChange(\'keluar\')" '
          + 'title="Saring menurut siapa yang mem-packing">'
          + '<option value="">Semua pem-packing</option></select>'
        : '')
    + '<div class="daterange">Dari <input type="date" id="'+kind+'Dari" onchange="onTrxFilterChange(\''+kind+'\')">'
    + ' s/d <input type="date" id="'+kind+'Sampai" onchange="onTrxFilterChange(\''+kind+'\')"></div>'
    + (sayaAdmin() && bisaTulis
        ? '<button type="button" class="btn ghost" onclick="rapikanNama()" title="Ganti nama panjang dari PDF dengan nama pendek di master barang">'
          + svgIcon("tukar") + 'Rapikan nama</button>'
        : '')
    + '<a class="btn ghost" id="'+kind+'Export" href="api/export/pdf.php?jenis='+kind+'">' + svgIcon("download") + 'Unduh PDF</a>'
    + '</div>';
  html += '<div id="'+kind+'Table"></div>';

  $("content").innerHTML = html;
  const f = trxFilters[kind];
  $(kind+"Cari").value   = f.q;
  $(kind+"Dari").value   = f.dari;
  $(kind+"Sampai").value = f.sampai;
  samakanTautanUnduhTrx(kind);

  renderTransaksiTable(kind);
  if(kind === "keluar" && bisaTulis){
    renderPdfImportStatus();
    renderPdfReview();
  }
}

/**
 * Samakan tautan "Unduh PDF" dengan penyaring yang sedang berlaku.
 *
 * ADA KARENA PDF-NYA DULU MENGABAIKAN PENCARIAN
 * Tautannya hanya diperbarui oleh onTrxFilterChange — yang dipanggil dropdown
 * keterangan dan kolom tanggal, TAPI BUKAN oleh kotak pencarian. Jadi mencari
 * sebuah barang lalu menekan Unduh PDF menghasilkan laporan seluruh transaksi,
 * bukan yang dicari. Sekarang satu fungsi ini dipanggil dari ketiga tempat:
 * saat layar digambar, saat mengetik di pencarian, dan saat penyaring lain
 * berubah.
 */
function samakanTautanUnduhTrx(kind){
  const ex = $(kind+"Export");
  if(!ex) return;
  const f = trxFilters[kind];
  ex.href = "api/export/pdf.php?jenis=" + kind
    + "&q=" + encodeURIComponent(f.q || "")
    + "&keterangan=" + encodeURIComponent(f.keterangan || "")
    + "&packing=" + encodeURIComponent(f.packing || "")
    + "&dari=" + encodeURIComponent(f.dari || "")
    + "&sampai=" + encodeURIComponent(f.sampai || "");
}

/* Nama pem-packing terakhir, diingat di peramban masing-masing.
 * Bukan di server: ini kenyamanan satu orang di satu komputer, dan menyimpannya
 * di server berarti nama satu petugas ikut terbawa ke layar petugas lain. */
function ingatPacking(){
  try { return localStorage.getItem("wms_packing") || ""; } catch(e){ return ""; }
}
function simpanIngatPacking(v){
  try { if(v) localStorage.setItem("wms_packing", v); } catch(e){ /* mode privat */ }
}

const onTrxSearchInput = debounce(function(kind){
  trxFilters[kind].q = $(kind+"Cari").value;
  trxFilters[kind].page = 1;
  samakanTautanUnduhTrx(kind);
  renderTransaksiTable(kind);
}, 300);

function onTrxFilterChange(kind){
  const f = trxFilters[kind];
  f.q      = $(kind+"Cari").value;
  f.dari   = $(kind+"Dari").value;
  f.sampai = $(kind+"Sampai").value;
  f.keterangan = $(kind+"FKet") ? $(kind+"FKet").value : "";
  f.packing    = $(kind+"FPacking") ? $(kind+"FPacking").value : "";
  f.page   = 1;
  samakanTautanUnduhTrx(kind);
  renderTransaksiTable(kind);
}
function trxGoPageMasuk(p){ trxFilters.masuk.page = p; renderTransaksiTable("masuk"); }
function trxGoPageKeluar(p){ trxFilters.keluar.page = p; renderTransaksiTable("keluar"); }

/* --- Picker autocomplete --- */
const onPickerInput = debounce(async function(kind){
  const el = $(kind+"Picker");
  if(!el) return;
  const q = el.value.trim();
  const listEl = $(kind+"PickerList");
  if(!listEl) return;
  if(!q){ listEl.style.display="none"; listEl.innerHTML=""; return; }

  let data;
  try{ data = await API.masterPick(q); }
  catch(e){ return; }

  // Pengguna mungkin sudah mengubah ketikannya saat respons tiba.
  if(el.value.trim() !== q) return;

  if(data.rows.length===0){
    listEl.innerHTML = '<div class="picker-item">Tidak ditemukan — isi manual di bawah.</div>';
    listEl.style.display="block";
    return;
  }
  listEl.innerHTML = data.rows.map(m =>
    '<div class="picker-item" onclick="pickMasterItem(\''+kind+'\',\''+esc(m.barcode).replace(/'/g,"\\'")+'\',\''+esc(m.nama).replace(/'/g,"\\'")+'\')">'
    + '<div>'+esc(m.nama)+'</div><div class="sub">'+esc(m.sku||"-")+' · '+esc(m.barcode)+'</div></div>'
  ).join("");
  listEl.style.display = "block";
}, 250);

function pickMasterItem(kind, barcode, nama){
  $(kind+"Barcode").value = barcode;
  $(kind+"Nama").value = nama;
  $(kind+"Picker").value = nama;
  $(kind+"PickerList").style.display = "none";
}

/* --- Pertukaran barang pada pencatatan manual ---------------------------- */

/** Buka atau tutup bagian pertukaran, dan bersihkan isinya saat ditutup. */
function toggleTukarKeluar(){
  const kotak = $("keluarTukarKotak");
  const cek   = $("keluarAdaTukar");
  if(!kotak || !cek) return;

  kotak.style.display = cek.checked ? "block" : "none";
  if(!cek.checked){
    // Dikosongkan supaya centang yang dibatalkan tidak meninggalkan isian
    // yang ikut terkirim pada pencatatan berikutnya.
    ["keluarTukarPicker", "keluarTukarBarcode", "keluarTukarNama"].forEach(id => {
      if($(id)) $(id).value = "";
    });
    if($("keluarTukarPickerList")) $("keluarTukarPickerList").style.display = "none";
  }
}

/** Pencarian barang untuk kolom "barang yang diminta". */
const onPickerTukar = debounce(async function(){
  const el = $("keluarTukarPicker");
  const listEl = $("keluarTukarPickerList");
  if(!el || !listEl) return;

  const q = el.value.trim();
  if(!q){ listEl.style.display = "none"; listEl.innerHTML = ""; return; }

  let data;
  try{ data = await API.masterPick(q); }
  catch(e){ return; }
  if(el.value.trim() !== q) return;          // ketikannya sudah berubah

  if(!data.rows.length){
    listEl.innerHTML = '<div class="picker-item">Tidak ditemukan — isi barcodenya manual.</div>';
    listEl.style.display = "block";
    return;
  }
  listEl.innerHTML = data.rows.map(m =>
    '<div class="picker-item" onclick="pickTukarItem(\''+esc(m.barcode).replace(/'/g,"\\'")+'\',\''+esc(m.nama).replace(/'/g,"\\'")+'\')">'
    + '<div>'+esc(m.nama)+'</div><div class="sub">'+esc(m.sku||"-")+' · '+esc(m.barcode)+'</div></div>'
  ).join("");
  listEl.style.display = "block";
}, 250);

function pickTukarItem(barcode, nama){
  $("keluarTukarBarcode").value = barcode;
  $("keluarTukarNama").value    = nama;
  $("keluarTukarPicker").value  = nama;
  $("keluarTukarPickerList").style.display = "none";
}

/* --- Simpan transaksi --- */
async function submitTransaksi(e, kind){
  e.preventDefault();
  const tombol = $(kind+"Submit");
  const body = {
    tanggal:    $(kind+"Tanggal").value || todayISO(),
    barcode:    $(kind+"Barcode").value.trim(),
    nama:       $(kind+"Nama").value.trim(),
    jumlah:     Number($(kind+"Jumlah").value),
    keterangan: $(kind+"Ket").value
  };
  if(kind === "keluar"){
    const pk = $("keluarPacking");
    if(pk) { body.packing_oleh = pk.value.trim(); simpanIngatPacking(body.packing_oleh); }
    const np = $("keluarNoPesanan");
    body.no_pesanan = np ? np.value.trim() : "";

    const adaTukar = $("keluarAdaTukar");
    if(adaTukar && adaTukar.checked){
      const bc = ($("keluarTukarBarcode").value || "").trim();
      if(!bc){
        toast("Isi barcode barang yang diminta, atau hapus centang pertukaran.", "err");
        return;
      }
      body.tukar = {
        barcode: bc,
        nama:    ($("keluarTukarNama").value || "").trim(),
        sku:     ""
      };
    }
  }
  if(!body.barcode || !body.nama || !body.jumlah){
    toast("Lengkapi barcode, nama, dan jumlah dulu.", "err");
    return;
  }

  if(tombol) tombol.disabled = true;
  setSaveStatus("saving");
  try{
    const res = await API.trxCreate(kind, body);
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    (res.peringatan || []).forEach(p => toast(p, "err"));

    $(kind+"Barcode").value=""; $(kind+"Nama").value="";
    $(kind+"Jumlah").value="";  $(kind+"Picker").value="";
    $(kind+"Ket").selectedIndex = 0;              // audit F5
    if(kind === "keluar" && $("keluarNoPesanan")) $("keluarNoPesanan").value = "";
    // Nama pem-packing SENGAJA tidak dikosongkan: orang yang sama biasanya
    // mem-packing beberapa pesanan berturut-turut.
    if(kind === "keluar" && $("keluarAdaTukar")){
      $("keluarAdaTukar").checked = false;
      toggleTukarKeluar();
    }

    trxFilters[kind].page = 1;
    renderTransaksiTable(kind);
  }catch(err){
    tampilGalat(err);
  }finally{
    if(tombol) tombol.disabled = false;
  }
}

async function renderTransaksiTable(kind){
  const wadah = $(kind+"Table");
  if(!wadah) return;
  const f = trxFilters[kind];

  let data;
  try{
    data = await API.trxList(kind, { q:f.q, dari:f.dari, sampai:f.sampai,
                                     keterangan:f.keterangan, packing:f.packing,
                                     page:f.page });
  }catch(e){ tampilGalat(e); return; }

  /* Isi dropdown penyaring keterangan.
   *
   * Pilihannya datang dari server: gabungan daftar yang berlaku sekarang dan
   * keterangan yang benar-benar ada di data, supaya catatan lama berketerangan
   * yang sudah dihapus dari Master tetap bisa ditemukan.
   *
   * Dibandingkan dengan isi elemennya sendiri, bukan dengan salinan di
   * memori: tabel digambar ulang tiap kali tabnya dibuka, dan dropdown yang
   * baru lahir selalu kosong. */
  const selPacking = $(kind+"FPacking");
  if(selPacking && Array.isArray(data.packing_options)){
    /* Diisi dari nama yang BENAR-BENAR ada di data, bukan daftar pegawai:
     * yang mem-packing sering bukan pemegang akun, dan nama yang tidak pernah
     * dipakai hanya memperpanjang dropdown. */
    const mau = '<option value="">Semua pem-packing</option>'
      + data.packing_options.map(v => '<option value="' + esc(v) + '">' + esc(v) + '</option>').join("");
    if(selPacking.innerHTML !== mau) selPacking.innerHTML = mau;
    selPacking.value = f.packing || "";
  }

  const selKet = $(kind+"FKet");
  if(selKet && (data.ket_filter || []).length){
    const mau = '<option value="">Semua keterangan</option>'
      + data.ket_filter.map(k => '<option value="'+esc(k)+'">'+esc(k)+'</option>').join("");
    if(selKet.innerHTML !== mau) selKet.innerHTML = mau;
    selKet.value = f.keterangan || "";
  }

  const jumlahLabel = kind==="masuk" ? "Masuk" : "Keluar";
  const showPesanan = kind === "keluar";

  let body = data.rows.map(r =>
    '<tr>'
    + '<td style="white-space:nowrap">'+fmtDate(r.tanggal)+'</td>'
    /* Nama di baris ini apa adanya dari picking list — sering panjang.
     * Nama pendek dari katalog disebut di bawahnya bila memang berbeda, karena
     * itulah nama yang dipakai orang gudang untuk mengenali barangnya. */
    + '<td style="font-weight:500">'+esc(r.nama)+(r.master_id===null?'<span class="flag-gen">TAK DIKENAL</span>':'')
      + (r.nama_master && r.nama_master !== r.nama
          ? '<div class="item-sub" style="font-family:Inter">'+esc(r.nama_master)+'</div>' : '')
      + '</td>'
    + '<td class="mono" style="font-size:11.5px; color:var(--slate)">'+esc(r.sku || "-")+'</td>'
    + '<td class="mono" style="font-size:11.5px; color:var(--slate)">'+esc(r.barcode)+'</td>'
    + '<td style="font-weight:600">'+fmtNum(r.jumlah)+'</td>'
    + '<td style="color:var(--slate)">'+esc(r.keterangan)+'</td>'
    + (showPesanan ? '<td class="mono" style="font-size:11.5px; color:var(--slate)">'+esc(r.no_pesanan || "-")+'</td>' : '')
    + (showPesanan ? '<td style="font-size:11.5px">'+esc(r.packing_oleh || "-")+'</td>' : '')
    + '<td style="color:var(--slate); font-size:11.5px">'+esc(r.oleh || "-")+'</td>'
    + (bolehHapus(kind)
        ? '<td class="num"><button class="icon-btn" onclick="deleteTransaksi(\''+kind+'\','+r.id+')" aria-label="Hapus">'+svgIcon("trash")+'</button></td>'
        : '')
    + '</tr>'
  ).join("");

  // +1 kolom SKU, +1 kolom Di-packing oleh (hanya barang keluar).
  const kolomJml = (showPesanan ? 10 : 8) - (bolehHapus(kind) ? 0 : 1);
  if(data.rows.length===0) body = '<tr class="empty-row"><td colspan="'+kolomJml+'">Belum ada catatan.</td></tr>';

  const headers = ["Tanggal","Barang","SKU","Barcode",jumlahLabel,"Keterangan"]
    .concat(showPesanan?["No. Pesanan","Di-packing oleh"]:[]).concat(["Oleh"]).concat(bolehHapus(kind)?[""]:[]);

  wadah.innerHTML = '<div class="table-card"><table style="min-width:' + (showPesanan ? 960 : 800) + 'px"><thead><tr>'
    + headers.map(h=>'<th>'+h+'</th>').join("")
    + '</tr></thead><tbody>'+body+'</tbody></table>'
    + '<div class="pagination"><span>' + fmtNum(data.total) + ' catatan · total ' + jumlahLabel.toLowerCase()
      + ' ' + fmtNum(data.total_jumlah) + ' pcs · halaman ' + data.page + ' dari ' + data.total_pages + '</span>'
    + '<span style="display:flex; gap:6px;">'
      + '<button class="btn ghost" ' + (data.page<=1?'disabled':'') + ' onclick="trxGoPage'+(kind==="masuk"?"Masuk":"Keluar")+'('+(data.page-1)+')">Sebelumnya</button>'
      + '<button class="btn ghost" ' + (data.page>=data.total_pages?'disabled':'') + ' onclick="trxGoPage'+(kind==="masuk"?"Masuk":"Keluar")+'('+(data.page+1)+')">Berikutnya</button>'
    + '</span></div>'
    + '</div>';
}

async function deleteTransaksi(kind, id){
  const ok = await konfirmasi(
    "Hapus catatan ini?",
    "Catatan transaksi akan dihapus dan perhitungan stok ikut berubah. Data masih bisa dipulihkan lewat database bila perlu.",
    "Hapus catatan"
  );
  if(!ok) return;
  setSaveStatus("saving");
  try{
    const res = await API.trxDelete(kind, id);
    setSaveStatus("ok");
    toast(res.pesan || "Dihapus.");
    renderTransaksiTable(kind);
  }catch(e){ tampilGalat(e); }
}

/* ---------------------------------------------------------------- */
/* Impor Barang Keluar dari PDF Picking List                         */
/* ---------------------------------------------------------------- */
function handlePdfUpload(event){
  const file = event.target.files && event.target.files[0];
  if(!file) return;
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if(!isPdf){
    toast("File harus berformat PDF.", "err");
    event.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = function(e){ prosesPdf(e.target.result, file.name); };
  reader.onerror = function(){
    pdfImport = { status:"error", header:null, rows:[], fileName:file.name, fileHash:"", tanggal:"", packingOleh:ingatPacking(), cocok:{}, cocokSku:{}, duplikat:null };
    renderPdfImportStatus(); renderPdfReview();
  };
  pdfImport = { status:"parsing", header:null, rows:[], fileName:file.name, fileHash:"", tanggal:"", packingOleh:ingatPacking(), cocok:{}, cocokSku:{}, duplikat:null };
  renderPdfImportStatus(); renderPdfReview();
  reader.readAsArrayBuffer(file);
}

async function prosesPdf(arrayBuffer, fileName){
  if(!window["pdfjsLib"]){
    pdfImport = { status:"error", header:null, rows:[], fileName, fileHash:"", tanggal:"", cocok:{}, cocokSku:{}, duplikat:null };
    renderPdfImportStatus(); renderPdfReview();
    toast("Pembaca PDF gagal dimuat.", "err");
    return;
  }
  try{
    // Hash dihitung dari salinan, karena pdf.js memindahkan (detach) buffer.
    const hash = await hitungHashPdf(arrayBuffer.slice(0));
    const parsed = await parsePdfPickingList(arrayBuffer);

    // Tanggal awal diambil dari tanggal cetak PDF bila ada (audit D6),
    // bukan selalu hari ini seperti prototipe.
    let tanggal = todayISO();
    const tc = (parsed.header && parsed.header.tanggalCetak) || "";
    const m = tc.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if(m){
      tanggal = m[3] + "-" + String(m[2]).padStart(2,"0") + "-" + String(m[1]).padStart(2,"0");
    }

    pdfImport = {
      status: parsed.rows.length ? "ready" : "empty",
      header: parsed.header, rows: parsed.rows,
      fileName, fileHash: hash, tanggal, cocok:{}, cocokSku:{}, duplikat:null
    };

    if(parsed.rows.length){
      await cekBarcodeMassal();
      const lewatSku = samakanDenganMaster();
      if(lewatSku){
        toast(lewatSku + " baris tidak mencantumkan barcode di PDF dan dicocokkan lewat SKU.");
      }
      await cekDuplikatImpor();
    }
  }catch(err){
    console.error(err);
    pdfImport = { status:"error", header:null, rows:[], fileName, fileHash:"", tanggal:"", cocok:{}, cocokSku:{}, duplikat:null };
  }
  renderPdfImportStatus();
  renderPdfReview();
}

/** Cek semua barcode dan SKU sekaligus, bukan satu permintaan per baris. */
async function cekBarcodeMassal(){
  const barcodes = pdfImport.rows.map(r => r.barcode).filter(b => b);
  const skus     = pdfImport.rows.map(r => r.sku).filter(b => b);
  if(!barcodes.length && !skus.length){
    pdfImport.cocok = {}; pdfImport.cocokSku = {}; return;
  }
  try{
    const res = await API.post("master/cek_barcode.php", { barcodes: barcodes, skus: skus });
    pdfImport.cocok    = res.ditemukan || {};
    pdfImport.cocokSku = res.ditemukan_sku || {};
  }catch(e){ pdfImport.cocok = {}; pdfImport.cocokSku = {}; }
}

/**
 * Ganti nama dan SKU hasil baca PDF dengan yang tercatat di master.
 *
 * Picking list marketplace memakai judul etalase yang panjang, penuh kata
 * kunci pencarian ("Kaos Kaki Futsal Pendek Anti Slip Olahraga Sepak Bola
 * Tebal Sebetis Dewasa... Variant: Putih"). Yang dipakai gudang adalah nama
 * pendek di master. Karena barcodenya sudah cocok, produknya sudah pasti
 * sama — jadi nama master yang dipakai.
 *
 * Setelah itu keadaan tiap baris dipotret sebagai `asli`. Potret inilah
 * pembanding untuk mendeteksi pertukaran: perubahan barcode atau SKU SETELAH
 * titik ini berarti admin sengaja menukar produknya.
 */
function samakanDenganMaster(){
  let lewatSku = 0;
  pdfImport.rows.forEach(r => {
    const bcPdf = r.barcode;            // sebagaimana tercetak di PDF
    let m = r.barcode ? pdfImport.cocok[r.barcode] : null;

    // Barcodenya kosong atau tidak dikenal: coba lewat SKU.
    //
    // Picking list Desty hanya mencetak gambar barcode untuk barang yang di
    // sana belum punya barcode terdaftar, jadi kolomnya memang kosong
    // sementara SKU-nya ada dan dikenal di master kita. Baris seperti itu
    // dulu tidak bisa disimpan sama sekali, dan karena satu baris cacat
    // membatalkan seluruh impor, satu barang tanpa barcode cukup untuk
    // menggagalkan satu picking list penuh.
    //
    // SKU kembar tidak dipakai: menebak salah satunya berarti memotong stok
    // barang yang salah, jadi barisnya dibiarkan untuk diisi tangan.
    if(!(m && typeof m === "object") && r.sku){
      const s = pdfImport.cocokSku[r.sku];
      if(s && typeof s === "object" && !s.ganda && s.barcode){
        m = s;
        r.barcode = s.barcode;
        lewatSku++;
      }
    }

    if(m && typeof m === "object"){
      r.nama = m.nama;
      r.sku  = m.sku || "";
    }
    r.pilih = true;                       // semua baris tercentang secara bawaan

    // Kolom barcode yang MEMANG kosong lalu diisi dari SKU bukan pertukaran
    // produk — tidak ada yang digantikan, jadi jangan diberi tanda tukar.
    // Tapi barcode yang tercetak lalu DIGANTI karena tidak dikenal memang
    // pertukaran, dan itu harus terlihat: ikon tukar di tabel review, dan
    // catatan pertukaran di sisi server.
    r.asli = {
      barcode: bcPdf !== "" ? bcPdf : r.barcode,
      nama:    r.nama,
      sku:     r.sku
    };
  });
  return lewatSku;
}

async function cekDuplikatImpor(){
  try{
    const res = await API.importCek({
      no_picking: (pdfImport.header && pdfImport.header.noPicking) || "",
      file_hash:  pdfImport.fileHash
    });
    pdfImport.duplikat = res.duplikat ? res : null;
  }catch(e){ pdfImport.duplikat = null; }
}

function renderPdfImportStatus(){
  const el = $("pdfImportStatus");
  const card = $("pdfImportCard");
  if(!el) return;
  if(pdfImport.status==="parsing") el.innerHTML = '<div style="padding:10px 0; color:var(--slate); font-size:13px;">Membaca file PDF ('+esc(pdfImport.fileName)+')…</div>';
  else if(pdfImport.status==="error") el.innerHTML = '<div style="padding:10px 0; color:var(--danger); font-size:13px;">Gagal membaca PDF ini. Pastikan filenya adalah Picking List yang valid, atau isi manual di bawah.</div>';
  else if(pdfImport.status==="empty") el.innerHTML = '<div style="padding:10px 0; color:var(--amber); font-size:13px;">Tidak ada baris barang yang terbaca dari PDF ini. Coba file lain, atau isi manual di bawah.</div>';
  else el.innerHTML = "";
  if(card) card.classList.toggle("has-review", pdfImport.status==="ready");
}

function pdfRowStatusBadge(r){
  if(!r.barcode) return '<span class="badge kritis">'+svgIcon("alert")+'Barcode kosong</span>';
  if(Object.prototype.hasOwnProperty.call(pdfImport.cocok, r.barcode)){
    return '<span class="badge aman">'+svgIcon("check")+'Cocok master</span>';
  }
  // Barcode yang barusan diisikan dari master tidak ada dalam daftar yang
  // ditanyakan ke server — yang ditanyakan barcode hasil baca PDF. Tanpa
  // cabang ini, baris yang justru sudah dikenali malah dicap "Tak dikenal".
  const s = r.sku ? pdfImport.cocokSku[r.sku] : null;
  if(s && typeof s === "object" && s.barcode === r.barcode){
    return '<span class="badge aman">'+svgIcon("check")+'Cocok lewat SKU</span>';
  }
  return '<span class="badge rendah">'+svgIcon("alert")+'Tak dikenal</span>';
}

/** Apakah baris ini produknya sudah ditukar dari hasil baca PDF? */
function barisDitukar(r){
  if(!r || !r.asli) return false;
  return (r.asli.barcode || "") !== (r.barcode || "")
      || (r.asli.sku || "")     !== (r.sku || "");
}

/** Sel status + ikon pertukaran, dirender ulang sendiri saat baris berubah. */
function selStatusPdf(r, idx){
  let html = pdfRowStatusBadge(r);
  if(barisDitukar(r)){
    html += '<button type="button" class="icon-btn tukar" data-tukar="' + idx + '"'
      + ' title="Produk ditukar - klik untuk melihat perbandingannya"'
      + ' aria-label="Lihat detail pertukaran">' + svgIcon("tukar") + '</button>';
  }
  return html;
}

function pdfReviewRowHtml(r, idx){
  // Nama barang dan No. Pesanan memakai <textarea>, bukan <input>: teks yang
  // lebih panjang dari kolomnya turun ke baris berikutnya, tidak terpotong.
  // Tingginya menyesuaikan isi lewat tumbuhkanArea().
  const dicentang = r.pilih !== false;
  return '<tr class="' + (dicentang ? "" : "tak-dipilih") + '">'
    + '<td><input type="text" class="mono" value="'+esc(r.barcode)+'" oninput="updatePdfRow('+idx+',\'barcode\',this.value)"></td>'
    + '<td><textarea rows="1" oninput="updatePdfRow('+idx+',\'nama\',this.value)">'+esc(r.nama)+'</textarea></td>'
    + '<td><input type="text" class="mono" value="'+esc(r.sku)+'" oninput="updatePdfRow('+idx+',\'sku\',this.value)"></td>'
    + '<td class="num"><input type="number" min="0" style="text-align:right" value="'+(r.qty||0)+'" oninput="updatePdfRow('+idx+',\'qty\',this.value)"></td>'
    + '<td><textarea rows="1" class="mono" oninput="updatePdfRow('+idx+',\'noPesanan\',this.value)">'+esc(r.noPesanan)+'</textarea></td>'
    + '<td><select onchange="updatePdfRow('+idx+',\'keterangan\',this.value)">' + KET_KELUAR.map(k=>'<option'+(r.keterangan===k?' selected':'')+'>'+esc(k)+'</option>').join("") + '</select></td>'
    + '<td id="pdfRowStatus'+idx+'">' + selStatusPdf(r, idx) + '</td>'
    + '<td class="aksi-baris">'
      + '<label class="centang" title="Centang untuk ikut disimpan">'
        + '<input type="checkbox" ' + (dicentang ? "checked" : "") + ' data-pilih="' + idx + '"'
        + ' aria-label="Ikutkan baris ini saat menyimpan"></label>'
      + '<button type="button" class="icon-btn bahaya" onclick="removePdfReviewRow('+idx+')" aria-label="Hapus baris">'+svgIcon("trash")+'</button>'
    + '</td>'
    + '</tr>';
}

function renderPdfReview(){
  const el = $("pdfReviewArea");
  if(!el) return;
  if(pdfImport.status !== "ready" || !pdfImport.rows.length){ el.innerHTML = ""; return; }

  const h = pdfImport.header || {};
  let html = "";

  if(pdfImport.duplikat){
    const b = pdfImport.duplikat.batch || {};
    html += '<div class="warn-box">' + esc(pdfImport.duplikat.alasan || "Picking list ini sudah pernah diimpor.")
      + ' Sebelumnya: ' + esc(b.jumlah_baris || 0) + ' baris pada ' + esc(b.created_at || "-")
      + ' oleh ' + esc(b.diimpor_oleh || "-") + '.'
      + ' Menyimpannya lagi akan memotong stok untuk kedua kalinya.</div>';
  }

  html += '<div class="pdf-meta">';
  if(h.noPicking) html += '<span><b>No Pick:</b> '+esc(h.noPicking)+'</span>';
  if(h.tanggalCetak) html += '<span><b>Tanggal cetak:</b> '+esc(h.tanggalCetak)+'</span>';
  if(h.dicetakOleh) html += '<span><b>Dicetak oleh:</b> '+esc(h.dicetakOleh)+'</span>';
  if(h.jumlahPesanan) html += '<span><b>Jumlah Pesanan:</b> '+esc(h.jumlahPesanan)+'</span>';
  html += '<span><b>'+pdfImport.rows.length+'</b> baris barang terbaca</span>';
  html += '</div>';

  const jmlTakDikenal = pdfImport.rows.filter(r => r.barcode && !Object.prototype.hasOwnProperty.call(pdfImport.cocok, r.barcode)).length;
  const jmlKosong = pdfImport.rows.filter(r => !r.barcode).length;
  if(jmlTakDikenal || jmlKosong){
    html += '<div class="info-box">'
      + (jmlKosong ? '<b>'+jmlKosong+'</b> baris barcodenya kosong dan wajib dilengkapi. ' : '')
      + (jmlTakDikenal ? '<b>'+jmlTakDikenal+'</b> baris barcodenya belum terdaftar di master — tetap bisa disimpan, tapi belum mempengaruhi perhitungan stok.' : '')
      + '</div>';
  }

  html += '<div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">'
    + '<label class="field-label" style="margin:0">Tanggal transaksi</label>'
    + '<input type="date" style="width:auto" value="'+esc(pdfImport.tanggal)+'" onchange="pdfImport.tanggal=this.value">'
    + '<span style="font-size:12px; color:var(--slate)">Diisi dari tanggal cetak PDF bila terbaca.</span>'
    + '</div>';

  /* Siapa yang mem-packing seluruh isi picking list ini. Satu nama untuk satu
   * berkas: yang dikerjakan sekali jalan biasanya dikerjakan satu orang, dan
   * meminta nama per baris pada impor berisi ratusan baris hanya akan
   * dikosongkan. Kalau memang berbeda per baris, barisnya bisa diperbaiki
   * sesudah tersimpan lewat menu Barang keluar. */
  html += '<div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">'
    + '<label class="field-label" style="margin:0" for="pdfPacking">Di-packing oleh</label>'
    + '<input type="text" id="pdfPacking" style="width:auto" maxlength="100"'
      + ' placeholder="Nama pem-packing" value="'+esc(pdfImport.packingOleh || "")+'"'
      + ' onchange="pdfImport.packingOleh=this.value.trim()">'
    + '<span style="font-size:12px; color:var(--slate)">Berlaku untuk seluruh baris di berkas ini.</span>'
    + '</div>';

  html += '<div style="font-size:12.5px; color:var(--slate); margin-bottom:8px;">Cek data di bawah ini sudah sesuai fisik barang atau belum. Ubah bila perlu, lalu tekan <strong>Konfirmasi &amp; Simpan</strong> untuk mencatatnya sebagai barang keluar.</div>';
  html += '<div class="pilih-bar">'
    + '<label class="centang"><input type="checkbox" id="pdfPilihSemua" checked'
      + ' aria-label="Centang semua baris"> Centang semua</label>'
    + '<span id="pdfRingkasPilih"></span>'
    + '</div>';
  html += '<div class="table-card" style="overflow:auto"><table class="pdf-review"><thead><tr>'
    + ["Barcode","Nama barang","SKU","Qty","No. Pesanan","Keterangan","Status","Pilih"].map(h2=>'<th'+(h2==="Qty"?' class="num"':'')+'>'+h2+'</th>').join("")
    + '</tr></thead><tbody id="pdfReviewBody">'
    + pdfImport.rows.map((r,idx)=>pdfReviewRowHtml(r,idx)).join("")
    + '</tbody></table></div>';
  html += '<div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; flex-wrap:wrap; gap:8px;">'
    + '<button type="button" class="btn ghost" onclick="addPdfReviewRow()">'+svgIcon("plus")+'Tambah baris</button>'
    + '<div style="display:flex; gap:8px; flex-wrap:wrap;">'
      + '<button type="button" class="btn ghost" onclick="cancelPdfReview()">'+svgIcon("x")+'Batalkan impor</button>'
      + '<button type="button" class="btn safe" id="pdfConfirmBtn" onclick="confirmPdfReview()">'+svgIcon("check")+'Konfirmasi &amp; Simpan Semua</button>'
    + '</div></div>';
  el.innerHTML = html;

  // Tinggi textarea baru bisa dihitung setelah elemennya masuk ke halaman.
  tumbuhkanSemuaArea();
  ringkasPilihan();
}

/**
 * Samakan tinggi textarea dengan isinya, supaya teks yang membungkus ke
 * baris kedua tetap terlihat seluruhnya tanpa perlu digulir.
 */
function tumbuhkanArea(el){
  if(!el) return;
  el.style.height = "auto";
  el.style.height = (el.scrollHeight + 2) + "px";
}

/** Terapkan ke seluruh textarea di tabel review. */
function tumbuhkanSemuaArea(){
  const body = $("pdfReviewBody");
  if(!body) return;
  body.querySelectorAll("textarea").forEach(tumbuhkanArea);
}

// Enter di dalam textarea akan menyisipkan baris baru — tidak diinginkan
// untuk nama barang maupun nomor pesanan. Tekanan Enter diabaikan, dan
// tinggi disesuaikan ulang setiap kali isinya berubah.
document.addEventListener("keydown", function(e){
  if(e.key === "Enter" && e.target.matches && e.target.matches(".pdf-review textarea")){
    e.preventDefault();
  }
});
document.addEventListener("input", function(e){
  if(e.target.matches && e.target.matches(".pdf-review textarea")){
    tumbuhkanArea(e.target);
  }
});

let cekBarcodeTertunda = null;
function updatePdfRow(idx, field, value){
  const r = pdfImport.rows[idx];
  if(!r) return;
  r[field] = field==="qty" ? (parseInt(value,10)||0) : value;

  // Barcode DAN SKU sama-sama menentukan produk mana yang stoknya dipotong,
  // jadi keduanya memicu pencarian ulang ke master.
  if(field==="barcode" || field==="sku"){
    segarkanSelStatus(idx);
    clearTimeout(cekBarcodeTertunda);
    cekBarcodeTertunda = setTimeout(async ()=>{
      await cekBarcodeMassal();
      ikutkanDataMaster(idx, field);
      pdfImport.rows.forEach((row,i)=> segarkanSelStatus(i));
    }, 500);
  }
}

/** Gambar ulang sel Status satu baris saja, tanpa menyentuh isian lain. */
function segarkanSelStatus(idx){
  const el = $("pdfRowStatus"+idx);
  const r  = pdfImport.rows[idx];
  if(el && r) el.innerHTML = selStatusPdf(r, idx);
}

/**
 * Setelah barcode atau SKU sebuah baris diganti, ikutkan data master.
 *
 * Barcode adalah kunci yang menentukan barang mana yang stoknya berkurang.
 * Membiarkan nama lama menempel pada barcode baru membuat catatan barang
 * keluar menyebut produk yang berbeda dari yang benar-benar dipotong.
 *
 * @param {string} asal kolom yang barusan diubah: "barcode" atau "sku"
 */
function ikutkanDataMaster(idx, asal){
  const r = pdfImport.rows[idx];
  if(!r) return;

  let m = null;
  if(asal === "sku" && r.sku){
    m = pdfImport.cocokSku[r.sku];
    // SKU tidak dijamin unik di master; beri tahu agar admin memastikan.
    if(m && m.ganda) toast("SKU " + r.sku + " dipakai lebih dari satu barang. Pakai barcode bila ragu.", "err");
    if(m && typeof m === "object") r.barcode = m.barcode || r.barcode;
  } else if(r.barcode){
    m = pdfImport.cocok[r.barcode];
  }
  if(!m || typeof m !== "object") return;   // tidak dikenal, biarkan apa adanya

  const namaLama = r.nama;
  r.nama = m.nama;
  r.sku  = m.sku || "";

  // Perbarui isi kolomnya langsung, bukan menggambar ulang seluruh tabel -
  // menggambar ulang akan merebut fokus dari kolom yang sedang diketik.
  const baris = document.querySelectorAll("#pdfReviewBody tr")[idx];
  if(baris){
    const inputBc  = baris.querySelector("td:nth-child(1) input");
    const areaNama = baris.querySelector("td:nth-child(2) textarea");
    const inputSku = baris.querySelector("td:nth-child(3) input");
    if(inputBc && document.activeElement !== inputBc)   inputBc.value  = r.barcode;
    if(areaNama){ areaNama.value = r.nama; tumbuhkanArea(areaNama); }
    if(inputSku && document.activeElement !== inputSku) inputSku.value = r.sku;
  }
  segarkanSelStatus(idx);

  if(namaLama !== r.nama) toast("Produk disesuaikan: " + r.nama);
}


/* ---------------------------------------------------------------- */
/* Centang baris & dialog pertukaran                                 */
/* ---------------------------------------------------------------- */

/** Baris baru ikut tercentang, dan punya potret asal seperti baris dari PDF. */
function siapkanBarisBaru(r){
  if(r.pilih === undefined) r.pilih = true;
  if(!r.asli) r.asli = { barcode:r.barcode || "", nama:r.nama || "", sku:r.sku || "" };
  return r;
}

function setPilihSemua(nilai){
  pdfImport.rows.forEach(r => { r.pilih = !!nilai; });
  renderPdfReview();
}

/** Ringkasan berapa baris yang akan ikut tersimpan. */
function ringkasPilihan(){
  const total = pdfImport.rows.length;
  const dipilih = pdfImport.rows.filter(r => r.pilih !== false).length;
  const el = $("pdfRingkasPilih");
  if(el){
    el.innerHTML = '<b>' + fmtNum(dipilih) + '</b> dari ' + fmtNum(total)
      + ' baris akan disimpan.'
      + (dipilih < total ? ' Baris yang tidak dicentang dilewati.' : '');
  }
  const kotakSemua = $("pdfPilihSemua");
  if(kotakSemua){
    kotakSemua.checked = dipilih === total && total > 0;
    kotakSemua.indeterminate = dipilih > 0 && dipilih < total;
  }
}

/** Dialog perbandingan produk lama vs produk baru. */
function bukaDialogTukar(idx){
  const r = pdfImport.rows[idx];
  if(!r || !r.asli) return;

  const sisi = (judul, barcode, nama, sku, warna) =>
    '<div class="tukar-sisi ' + warna + '">'
    + '<div class="tukar-judul">' + esc(judul) + '</div>'
    + '<div class="tukar-nama">' + esc(nama || "(tanpa nama)") + '</div>'
    + '<div class="tukar-kode">Barcode: <b>' + esc(barcode || "-") + '</b></div>'
    + '<div class="tukar-kode">SKU: <b>' + esc(sku || "-") + '</b></div>'
    + '</div>';

  const beda = [];
  if((r.asli.barcode || "") !== (r.barcode || "")) beda.push("barcode");
  if((r.asli.sku || "") !== (r.sku || "")) beda.push("SKU");

  const m = modalKonten(true);
  m.isi(
    '<div class="modal-head"><div>'
    + '<h3>Pertukaran produk</h3>'
    + '<div style="font-size:12.5px; color:var(--slate); margin-top:2px;">'
    + 'Yang diubah: ' + esc(beda.join(" dan ")) + '. Stok yang dipotong berpindah ke produk baru.</div>'
    + '</div>'
    + '<button type="button" class="icon-btn" data-act="tutup" aria-label="Tutup">' + svgIcon("x") + '</button>'
    + '</div>'
    + '<div class="tukar-banding">'
      + sisi("Produk dari PDF", r.asli.barcode, r.asli.nama, r.asli.sku, "lama")
      + '<div class="tukar-panah">' + svgIcon("tukar") + '</div>'
      + sisi("Produk pengganti", r.barcode, r.nama, r.sku, "baru")
    + '</div>'
    + '<div class="info-box" style="margin-top:14px; margin-bottom:0;">'
    + 'Qty <b>' + fmtNum(r.qty || 0) + '</b> akan dipotong dari produk pengganti. '
    + 'Pertukaran ini tercatat di menu <b>Pertukaran barang</b> setelah disimpan.</div>'
    + '<div class="modal-act" style="margin-top:16px;">'
      + '<button type="button" class="btn ghost" data-act="batalkan-tukar">Kembalikan ke produk PDF</button>'
      + '<button type="button" class="btn" data-act="tutup">Tutup</button>'
    + '</div>'
  );

  m.el.addEventListener("click", ev => {
    if(ev.target.closest('[data-act="batalkan-tukar"]')){
      r.barcode = r.asli.barcode;
      r.nama    = r.asli.nama;
      r.sku     = r.asli.sku;
      m.tutup();
      renderPdfReview();
      toast("Dikembalikan ke produk asli dari PDF.");
    }
  });
}

function addPdfReviewRow(){
  if(pdfImport.status !== "ready"){ pdfImport.status = "ready"; pdfImport.header = pdfImport.header || {}; }
  if(!pdfImport.tanggal) pdfImport.tanggal = todayISO();
  pdfImport.rows.push(siapkanBarisBaru({ barcode:"", nama:"", sku:"", qty:0, noPesanan:"", keterangan:"Pesanan MP" }));
  renderPdfReview();
}

function removePdfReviewRow(idx){
  pdfImport.rows.splice(idx,1);
  if(!pdfImport.rows.length){ pdfImport.status = "empty"; }
  renderPdfImportStatus();
  renderPdfReview();
}

function cancelPdfReview(){
  pdfImport = { status:"idle", header:null, rows:[], fileName:"", fileHash:"", tanggal:"", cocok:{}, cocokSku:{}, duplikat:null };
  if($("pdfGalatImpor")) $("pdfGalatImpor").innerHTML = "";
  const fi = $("pdfFileInput");
  if(fi) fi.value = "";
  renderPdfImportStatus();
  renderPdfReview();
}

async function confirmPdfReview(){
  const rows = pdfImport.rows;
  if(!rows.length){ toast("Tidak ada data untuk disimpan.", "err"); return; }

  // Hanya baris tercentang yang divalidasi dan disimpan.
  const dipilih = rows.filter(r => r.pilih !== false);
  if(!dipilih.length){ toast("Centang minimal satu baris untuk disimpan.", "err"); return; }

  // Nomor barisnya disebut. Pada picking list berisi puluhan baris, "ada
  // yang belum lengkap" memaksa petugas memeriksa satu per satu.
  const kurang = [];
  pdfImport.rows.forEach((r, i) => {
    if(r.pilih !== false && (!r.barcode || !r.qty)) kurang.push(i + 1);
  });
  if(kurang.length){
    toast("Baris " + kurang.slice(0, 8).join(", ") + (kurang.length > 8 ? ", …" : "")
      + " belum lengkap: isi Barcode dan Qty, atau hapus centangnya.", "err");
    return;
  }

  if(pdfImport.duplikat){
    const ok = await konfirmasi(
      "Impor ulang picking list ini?",
      (pdfImport.duplikat.alasan || "") + " Menyimpannya lagi akan memotong stok untuk kedua kalinya.",
      "Ya, impor lagi"
    );
    if(!ok) return;
  }

  const tombol = $("pdfConfirmBtn");
  if(tombol) tombol.disabled = true;
  if($("pdfGalatImpor")) $("pdfGalatImpor").innerHTML = "";
  setSaveStatus("saving");

  // Yang dikirim hanya baris tercentang, dan hanya kolom yang dibaca
  // server. Baris hasil parse ikut membawa sisa keadaan antarmuka, dan judul
  // etalase marketplace bisa ratusan karakter; keduanya memperbesar badan
  // permintaan tanpa guna — dan badan yang besar adalah yang paling sering
  // dipangkas pengaman hosting.
  const kirim = dipilih.map(r => {
    const b = {
      barcode:    r.barcode,
      nama:       String(r.nama || "").slice(0, 255),
      sku:        r.sku || "",
      qty:        r.qty,
      keterangan: r.keterangan || "",
      noPesanan:  r.noPesanan || ""
    };
    // Keadaan asli hanya perlu dikirim bila produknya memang ditukar — itu
    // satu-satunya yang membacanya di server. Pada baris biasa isinya sama
    // persis dengan kolom di atasnya, jadi mengirimnya cuma menggandakan
    // judul etalase yang panjang.
    if(barisDitukar(r)){
      b.asli = {
        barcode: (r.asli && r.asli.barcode) || "",
        sku:     (r.asli && r.asli.sku) || "",
        nama:    String((r.asli && r.asli.nama) || "").slice(0, 255)
      };
    }
    return b;
  });

  /* Picking list panjang dikirim sedikit-sedikit.
   *
   * Di server produksi, permintaan berisi lebih dari sekitar sepuluh baris
   * ditolak sebelum sampai ke PHP — jawabannya bukan JSON, jadi aplikasi
   * tidak pernah tahu alasannya, dan impor yang panjang tidak pernah bisa
   * disimpan. Dengan POTONGAN, ukuran tiap permintaan tetap kecil berapa pun
   * panjang picking listnya. Server menampungnya dan baru menulis apa pun
   * setelah perintah terakhir, jadi jaminan satu transaksi tidak berubah.
   *
   * Sesinya diingat di pdfImport: kalau penyimpanan gagal karena stok kurang
   * lalu petugas memilih lanjut, potongannya tidak perlu diunggah lagi.
   */
  const POTONG = 5;

  if(!pdfImport.sesiKirim){
    pdfImport.sesiKirim = Array.from({ length: 4 }, () =>
      Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, "0")).join("");
  }

  const unggahPotongan = async () => {
    for(let i = 0; i < kirim.length; i += POTONG){
      await API.importSave({
        sesi:   pdfImport.sesiKirim,
        potong: true,
        mulai:  i === 0,
        rows:   kirim.slice(i, i + POTONG)
      });
      setSaveStatus("saving", "Mengirim " + Math.min(i + POTONG, kirim.length)
        + " dari " + kirim.length + " baris…");
    }
    pdfImport.terunggah = true;
  };

  const kirimKe = async (abaikanStok) => {
    // Daftar pendek tetap dikirim sekaligus: satu permintaan, satu perjalanan.
    if(kirim.length <= POTONG){
      return API.importSave({
        header:  pdfImport.header || {},
        rows:    kirim,
        fileName: pdfImport.fileName,
        fileHash: pdfImport.fileHash,
        tanggal:  pdfImport.tanggal || todayISO(),
        packing_oleh: pdfImport.packingOleh || "",
        abaikanDuplikat: !!pdfImport.duplikat,
        abaikanStokKurang: !!abaikanStok
      });
    }
    if(!pdfImport.terunggah) await unggahPotongan();
    return API.importSave({
      sesi:    pdfImport.sesiKirim,
      selesai: true,
      header:  pdfImport.header || {},
      fileName: pdfImport.fileName,
      fileHash: pdfImport.fileHash,
      tanggal:  pdfImport.tanggal || todayISO(),
      packing_oleh: pdfImport.packingOleh || "",
      abaikanDuplikat: !!pdfImport.duplikat,
      abaikanStokKurang: !!abaikanStok
    });
  };

  const selesai = (res) => {
    // Diingat untuk impor berikutnya, sama seperti pada input manual.
    simpanIngatPacking(pdfImport.packingOleh || "");
    setSaveStatus("ok");
    toast(res.pesan || (res.tersimpan + " barang keluar berhasil disimpan."));
    (res.peringatan || []).forEach(p => toast(p, "err"));
    cancelPdfReview();
    trxFilters.keluar.page = 1;
    renderTransaksiTable("keluar");
  };

  try{
    selesai(await kirimKe(false));
  }catch(err){
    // Stok tercatat kurang bukan alasan menolak: picking list mencatat
    // barang yang sudah dikirim. Petugas yang memutuskan, dan bila ia
    // melanjutkan, stok barang itu menjadi minus sebagai tanda perlu
    // ditelusuri lewat stok opname.
    if(err.status === 409 && err.data && err.data.stok_kurang){
      const daftar = (err.detail || []).slice(0, 5).join("; ");
      const ok = await konfirmasi(
        "Stok sebagian barang tidak mencukupi",
        daftar + ((err.detail || []).length > 5 ? "; …" : "")
          + ". Picking list mencatat barang yang sudah dikirim, jadi ini "
          + "biasanya berarti stok di sistem yang belum benar. Simpan tetap? "
          + "Stok barang tersebut akan menjadi minus.",
        "Ya, simpan tetap"
      );
      if(!ok){
        setSaveStatus("ok");
        if(tombol) tombol.disabled = false;
        return;
      }
      try{
        setSaveStatus("saving");
        selesai(await kirimKe(true));
      }catch(err2){
        tampilGalat(err2);
      }finally{
        if(tombol) tombol.disabled = false;
      }
      return;
    }

    tampilGalat(err);

    // Jawaban yang tidak bisa diurai tidak menyebutkan sebabnya, dan menebak
    // sebabnya pernah menyesatkan: pesan sebelumnya menuduh pengaman hosting
    // padahal pengujian dari luar menunjukkan endpoint ini terbuka. Jadi
    // aplikasi memeriksanya sendiri, di tempat kejadian, dengan permintaan
    // yang tidak menulis apa pun.
    //
    // Hasilnya ditulis ke halaman, bukan sekadar toast: toast hilang sendiri
    // dalam beberapa detik, dan selama ini justru itulah satu-satunya tempat
    // bukti yang dibutuhkan sempat muncul.
    if(err.nonJson){
      tulisGalatImpor(err, "Menyiapkan uji…");
      const ringkas = await diagnosaImpor(kirim);
      tulisGalatImpor(err, ringkas);
    }
  }finally{
    if(tombol) tombol.disabled = false;
  }
}

/** Tulis jawaban mentah server ke halaman, supaya tidak ikut hilang. */
function tulisGalatImpor(err, ringkas){
  const el = $("pdfGalatImpor");
  if(!el) return;
  el.innerHTML = '<div class="warn-box">'
    + '<b>Penyimpanan ditolak sebelum sampai ke aplikasi.</b><br>'
    + 'Jawaban server: <span class="mono">' + esc(err.mentah || "(kosong)") + '</span><br>'
    + 'Hasil uji: ' + esc(ringkas) + '<br>'
    + 'Tangkap layar bagian ini; isinya yang menerangkan sebabnya.'
    + '</div>';
}

/**
 * Cari tahu kenapa penyimpanan impor dijawab tanpa JSON.
 *
 * Seluruh permintaannya memakai mode "periksa": server menjalankan semua
 * pemeriksaan lalu berhenti sebelum menulis, jadi mengulang permintaan yang
 * sama — utuh, separuh, seperempat — tidak berisiko menyimpan impor separuh
 * jadi. Yang dicari cuma satu: pada bentuk permintaan seperti apa jawabannya
 * berhenti bisa dibaca.
 */
async function diagnosaImpor(kirim){
  const dasar = {
    header: pdfImport.header || {},
    fileName: pdfImport.fileName,
    fileHash: pdfImport.fileHash,
    tanggal:  pdfImport.tanggal || todayISO(),
    abaikanDuplikat: true,
    abaikanStokKurang: true,
    periksa: true
  };

  const coba = async (baris) => {
    try{
      await API.importSave(Object.assign({}, dasar, { rows: baris }));
      return { ok: true };
    }catch(e){
      // Penolakan ber-JSON tetap "sampai": server menjawab, kita paham.
      return { ok: !e.nonJson, pesan: e.message };
    }
  };

  const satu  = await coba(kirim.slice(0, 1));
  const penuh = satu.ok ? await coba(kirim) : { ok: false };

  const lapor = (teks) => { toast("Uji: " + teks, "err"); return teks; };

  if(!satu.ok){
    return lapor("permintaan sekecil apa pun ke endpoint ini juga tidak terjawab, "
      + "jadi bukan soal banyaknya baris.");
  }
  if(penuh.ok){
    return lapor("permintaan yang sama persis kini terjawab normal. "
      + "Gangguannya sesaat — coba simpan lagi.");
  }

  // Satu baris lolos, semuanya tidak: cari batasnya dengan membelah dua.
  let lolos = 1, gagal = kirim.length;
  while(gagal - lolos > 1){
    const tengah = Math.floor((lolos + gagal) / 2);
    const r = await coba(kirim.slice(0, tengah));
    if(r.ok) lolos = tengah; else gagal = tengah;
  }

  // Batas yang sama diuji ulang dengan baris LAIN. Kalau yang menghalangi
  // isinya, potongan lain seukuran itu tetap lolos; kalau batasnya soal
  // banyaknya, potongan mana pun seukuran itu ikut tertahan.
  const lain = await coba(kirim.slice(-gagal));
  const sebab = lain.ok
    ? "isi salah satu baris di antara baris " + (lolos + 1) + "–" + gagal
    : "banyaknya baris dalam satu permintaan (batasnya " + lolos + ")";

  return lapor(lolos + " baris lolos, " + gagal + " tidak. Yang menghalangi: " + sebab + ".");
}

/* ---------------------------------------------------------------- */
/* Master barang                                                      */
/* ---------------------------------------------------------------- */
function renderMaster(){
  const daftarKategori = window.KATEGORI_OPTIONS || [];
  const opsiKategori = '<option value="">— Tanpa kategori —</option>'
    + daftarKategori.map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join("");

  const bisaTulis = bolehTulis();

  let html = "";
  if(!bisaTulis){
    html += '<div class="info-box">Akun ini hanya bisa melihat katalog barang.</div>';
  } else if(!bolehUbahCatatan()){
    html += '<div class="info-box">Menambah barang baru boleh. Mengubah atau menghapus '
      + 'barang yang sudah terdaftar hanya bisa dilakukan admin.</div>';
  }
  if(bisaTulis){
  html += '<form class="form-card" id="masterForm" onsubmit="submitMaster(event)">';
  html += '<div class="form-grid">';
  html += '<div><label class="field-label">SKU</label><input type="text" id="mSku" class="mono"></div>';
  html += '<div><label class="field-label">Kode barcode</label><input type="text" id="mBarcode" class="mono"></div>';
  html += '<div class="span2"><label class="field-label">Nama barang</label><input type="text" id="mNama"></div>';
  html += '<div><label class="field-label">Stok awal</label><input type="number" min="0" id="mStokAwal" value="0"></div>';
  html += '<div><label class="field-label">Stok minimal</label><input type="number" min="0" id="mStokMinimal" value="0"></div>';
  html += '<div><label class="field-label">Kategori</label><select id="mKategori">' + opsiKategori + '</select></div>';
  html += '</div>';
  html += '<div style="display:flex; gap:8px;"><button type="submit" class="btn" id="mSubmitBtn">'+svgIcon("plus")+'Tambah barang</button>'
    + '<button type="button" class="btn ghost" id="mCancelBtn" style="display:none" onclick="cancelEditMaster()">'+svgIcon("x")+'Batal</button></div>';
  html += '</form>';
  }
  html += '<div class="toolbar"><div class="search-wrap">'+svgIcon("search")+'<input type="text" id="masterSearch" placeholder="Cari SKU, barcode, atau nama…" oninput="onMasterSearchInput()"></div>'
    + '<a class="btn ghost" id="masterExport" href="api/export/pdf.php?jenis=master">'+svgIcon("download")+'Unduh PDF</a></div>';
  html += '<div id="masterResults"></div>';
  wadahIsi().innerHTML = html;
  $("masterSearch").value = masterFilters.q;
  refreshMasterTable();
}

const onMasterSearchInput = debounce(function(){
  masterFilters.q = $("masterSearch").value;
  masterFilters.page = 1;
  refreshMasterTable();
}, 300);

function masterGoPage(p){ masterFilters.page = p; refreshMasterTable(); }

async function refreshMasterTable(){
  const wadah = $("masterResults");
  if(!wadah) return;

  let data;
  try{
    data = await API.masterList({ q: masterFilters.q, page: masterFilters.page });
  }catch(e){ tampilGalat(e); return; }

  let rows = data.rows.map(m =>
    '<tr>'
    + '<td class="mono" style="font-size:11.5px">'+esc(m.sku||"-")+'</td>'
    + '<td class="mono" style="font-size:11.5px; color:var(--slate)">'+esc(m.barcode)
      + (m.barcode_asli===0 ? '<span class="flag-gen">SEMENTARA</span>' : '') + '</td>'
    + '<td style="font-weight:500">'+esc(m.nama)+'</td>'
    + '<td>'+fmtNum(m.stok_awal)+'</td>'
    + '<td>'+fmtNum(m.stok_minimal)+'</td>'
    + '<td style="color:var(--slate)">'+esc(m.kategori||'-')+'</td>'
    + (adaKolomAksi('master')
        ? '<td class="num" style="white-space:nowrap">'
          + (bolehUbahCatatan()
              ? '<button class="icon-btn" onclick="editMaster('+m.id+')" aria-label="Ubah">'+svgIcon("edit")+'</button>'
              : '')
          + (bolehHapus('master')
              ? '<button class="icon-btn" onclick="deleteMaster('+m.id+')" aria-label="Hapus">'+svgIcon("trash")+'</button>'
              : '')
          + '</td>'
        : '')
    + '</tr>'
  ).join("");
  if(data.rows.length===0) rows = '<tr class="empty-row"><td colspan="' + (adaKolomAksi('master')?7:6) + '">Tidak ada barang yang cocok.</td></tr>';

  const unduhM = $("masterExport");
  if(unduhM) unduhM.href = "api/export/pdf.php?jenis=master&q=" + encodeURIComponent(masterFilters.q);

  wadah.innerHTML = '<div class="table-card"><table style="min-width:720px"><thead><tr>'
    + ["SKU","Barcode","Nama barang","Stok awal","Stok minimal","Kategori"]
        .concat(adaKolomAksi('master')?[""]:[]).map(h=>'<th>'+h+'</th>').join("")
    + '</tr></thead><tbody>'+rows+'</tbody></table>'
    + paginationBar(data.total, data.page, data.total_pages, "masterGoPage")
    + '</div>';
}

async function submitMaster(e){
  e.preventDefault();
  const body = {
    id:           editingMasterId || 0,
    sku:          $("mSku").value.trim(),
    barcode:      $("mBarcode").value.trim(),
    nama:         $("mNama").value.trim(),
    stok_awal:    Number($("mStokAwal").value)||0,
    stok_minimal: Number($("mStokMinimal").value)||0,
    kategori:     $("mKategori").value
  };
  if(!body.barcode || !body.nama){
    toast("Lengkapi barcode dan nama barang dulu.", "err");
    return;
  }
  const tombol = $("mSubmitBtn");
  if(tombol) tombol.disabled = true;
  setSaveStatus("saving");
  try{
    const res = await API.masterSave(body);
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    resetMasterForm();
    refreshMasterTable();
  }catch(err){
    tampilGalat(err);
  }finally{
    if(tombol) tombol.disabled = false;
  }
}

async function editMaster(id){
  let data;
  try{
    // Ambil dari halaman yang sedang tampil; bila tidak ada, cari lewat API.
    data = await API.masterList({ q: masterFilters.q, page: masterFilters.page });
  }catch(e){ tampilGalat(e); return; }

  const m = data.rows.find(x => x.id === id);
  if(!m){ toast("Barang tidak ditemukan.", "err"); return; }

  editingMasterId = id;
  $("mSku").value = m.sku; $("mBarcode").value = m.barcode; $("mNama").value = m.nama;
  $("mStokAwal").value = m.stok_awal; $("mStokMinimal").value = m.stok_minimal;
  $("mKategori").value = m.kategori || "";
  $("mSubmitBtn").innerHTML = svgIcon("edit") + "Simpan perubahan";
  $("mCancelBtn").style.display = "inline-flex";
  $("masterForm").scrollIntoView({behavior:"smooth", block:"center"});
}

function cancelEditMaster(){ resetMasterForm(); }

function resetMasterForm(){
  editingMasterId = null;
  const f = ["mSku","mBarcode","mNama"];
  f.forEach(id => { if($(id)) $(id).value = ""; });
  if($("mStokAwal")) $("mStokAwal").value = "0";
  if($("mStokMinimal")) $("mStokMinimal").value = "0";
  if($("mKategori")) $("mKategori").value = "";
  if($("mSubmitBtn")) $("mSubmitBtn").innerHTML = svgIcon("plus") + "Tambah barang";
  if($("mCancelBtn")) $("mCancelBtn").style.display = "none";
}

async function deleteMaster(id){
  const ok = await konfirmasi(
    "Hapus barang ini dari master?",
    "Barang akan disembunyikan dari daftar. Riwayat transaksinya tetap tersimpan dan tidak ikut terhapus.",
    "Hapus barang"
  );
  if(!ok) return;
  setSaveStatus("saving");
  try{
    const res = await API.masterDel(id);
    setSaveStatus("ok");
    toast(res.pesan || "Dihapus.");
    refreshMasterTable();
  }catch(e){ tampilGalat(e); }
}


/**
 * Samakan nama pada catatan transaksi dengan nama di master barang.
 *
 * Catatan yang dibuat sebelum perbaikan "nama ikut master" masih memakai
 * judul etalase marketplace dari picking list — panjang dan sulit dibaca.
 * Karena barcodenya sudah cocok master, produknya sudah pasti sama.
 *
 * Dihitung dulu dan ditunjukkan contohnya sebelum apa pun diubah: ini
 * menulis ulang banyak baris sekaligus, jadi admin harus tahu persis apa
 * yang akan terjadi.
 */
async function rapikanNama(){
  let pra;
  try{
    pra = await API.post("master/samakan_nama.php", { pratinjau:true });
  }catch(e){ tampilGalat(e); return; }

  if(!pra.jumlah){
    toast("Semua nama sudah sama dengan master. Tidak ada yang perlu dirapikan.");
    return;
  }

  const contoh = (pra.contoh || []).map(c =>
    '<div class="rapikan-contoh">'
    + '<div class="rapikan-lama">' + esc(c.nama_lama) + '</div>'
    + '<div class="rapikan-baru">' + svgIcon("tukar") + esc(c.nama_baru) + '</div>'
    + '</div>'
  ).join("");

  const ok = await konfirmasiIsi(
    "Rapikan " + fmtNum(pra.jumlah) + " nama catatan?",
    '<p>Nama panjang dari PDF akan diganti dengan nama pendek yang tercatat di '
    + '<b>Master barang</b>. Barcode, jumlah, tanggal, dan nomor pesanan tidak berubah.</p>'
    + '<div class="rapikan-daftar">' + contoh + '</div>'
    + '<div class="info-box" style="margin:12px 0 0;">Baris yang barcodenya belum terdaftar '
    + 'di master dibiarkan apa adanya — tidak ada nama master untuk menggantinya.</div>',
    "Rapikan sekarang"
  );
  if(!ok) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("master/samakan_nama.php", {});
    setSaveStatus("ok");
    toast(res.pesan || "Nama dirapikan.");
    if(tab === "masuk" || tab === "keluar") renderTransaksiTable(tab);
    else if(tab === "riwayat") refreshRiwayat();
  }catch(e){ tampilGalat(e); }
}

/** Dialog konfirmasi dengan isi HTML, bukan sekadar satu kalimat. */
function konfirmasiIsi(judul, isiHtml, labelYa){
  return new Promise(resolve => {
    const m = modalKonten(true);
    let selesai = false;
    m.isi(
      '<div class="modal-head"><h3>' + esc(judul) + '</h3>'
      + '<button type="button" class="icon-btn" data-act="tutup" aria-label="Tutup">' + svgIcon("x") + '</button></div>'
      + '<div style="font-size:13px; color:var(--slate); line-height:1.55;">' + isiHtml + '</div>'
      + '<div class="modal-act" style="margin-top:16px;">'
        + '<button type="button" class="btn ghost" data-act="tutup">Batal</button>'
        + '<button type="button" class="btn" data-act="ya">' + esc(labelYa || "Lanjutkan") + '</button>'
      + '</div>'
    );
    m.el.addEventListener("click", ev => {
      if(ev.target.closest('[data-act="ya"]')){ selesai = true; m.tutup(); resolve(true); }
      else if(ev.target.closest('[data-act="tutup"]')){ selesai = true; m.tutup(); resolve(false); }
    });
    // Tutup lewat Escape atau klik latar juga dihitung sebagai batal.
    const amati = setInterval(() => {
      if(!document.body.contains(m.el)){
        clearInterval(amati);
        if(!selesai) resolve(false);
      }
    }, 200);
  });
}

/* ================================================================== */
/* Riwayat — gabungan barang masuk dan keluar                         */
/* ================================================================== */
let riwayatFilter = { q:"", dari:"", sampai:"", kategori:"Semua", basis:"", page:1 };

function renderRiwayat(){
  let html = '<div class="toolbar">'
    + '<div class="search-wrap">' + svgIcon("search")
      + '<input type="text" id="rwCari" placeholder="Cari nama barang, SKU, atau barcode&hellip;" oninput="onRiwayatCari()"></div>'
    + '<select id="rwKategori" onchange="onRiwayatFilter()"><option value="Semua">Semua kategori</option></select>'
    /* Titik mulai hitungannya. "Sejak opname terakhir" membuat kolom Stok awal
     * berisi keadaan pada penutupan opname terakhir — yang diminta gudang untuk
     * menelusuri selisih bulan berikutnya. Tidak ada transaksi yang dihapus;
     * yang berubah hanya dari mana hitungannya berangkat. */
    + '<select id="rwBasis" onchange="onRiwayatBasis()">'
      + '<option value="">Sejak awal</option>'
      + '<option value="opname">Sejak opname terakhir</option>'
      + '</select>'
    + '<div class="daterange" id="rwRentang">Dari <input type="date" id="rwDari" onchange="onRiwayatFilter()">'
      + ' s/d <input type="date" id="rwSampai" onchange="onRiwayatFilter()"></div>'
    + '<button type="button" class="btn ghost" onclick="resetRiwayat()">' + svgIcon("x") + 'Reset</button>'
    + '<a class="btn ghost" id="rwUnduh" href="api/export/pdf.php?jenis=riwayat">' + svgIcon("download") + 'Unduh PDF</a>'
    + '</div>'
    + '<div class="stat-row" id="rwRingkas"></div>'
    + '<div id="rwPatokan"></div>'
    + '<div id="rwHasil"></div>';

  $("content").innerHTML = html;
  $("rwCari").value   = riwayatFilter.q;
  $("rwDari").value   = riwayatFilter.dari;
  $("rwSampai").value = riwayatFilter.sampai;
  $("rwBasis").value  = riwayatFilter.basis;
  refreshRiwayat();
}

const onRiwayatCari = debounce(function(){
  riwayatFilter.q = $("rwCari").value;
  riwayatFilter.page = 1;
  refreshRiwayat();
}, 300);

function onRiwayatFilter(){
  riwayatFilter.q        = $("rwCari").value;
  riwayatFilter.kategori = $("rwKategori").value;
  riwayatFilter.dari     = $("rwDari").value;
  riwayatFilter.sampai   = $("rwSampai").value;
  riwayatFilter.page     = 1;
  /* Mengisi tanggal sendiri berarti memilih rentangnya sendiri, jadi
   * patokan opname dilepas — kalau tidak, tanggal yang diketik diam-diam
   * diabaikan server dan orangnya tidak pernah tahu kenapa. */
  if(riwayatFilter.dari || riwayatFilter.sampai){
    riwayatFilter.basis = "";
    if($("rwBasis")) $("rwBasis").value = "";
  }
  refreshRiwayat();
}

/** Titik mulai hitungan: sejak awal, atau sejak opname terakhir ditutup. */
function onRiwayatBasis(){
  riwayatFilter.basis = $("rwBasis").value;
  riwayatFilter.page  = 1;
  if(riwayatFilter.basis === "opname"){
    // Tanggalnya ditentukan server dari sesi opname itu sendiri.
    riwayatFilter.dari = "";
    riwayatFilter.sampai = "";
    $("rwDari").value = ""; $("rwSampai").value = "";
  }
  refreshRiwayat();
}

function resetRiwayat(){
  riwayatFilter = { q:"", dari:"", sampai:"", kategori:"Semua", basis:"", page:1 };
  $("rwCari").value = ""; $("rwKategori").value = "Semua";
  $("rwDari").value = ""; $("rwSampai").value = "";
  if($("rwBasis")) $("rwBasis").value = "";
  refreshRiwayat();
}

function riwayatGoPage(p){ riwayatFilter.page = p; refreshRiwayat(); }

async function refreshRiwayat(){
  const wadah = $("rwHasil");
  if(!wadah) return;

  let d;
  try{
    d = await API.get("riwayat/list.php", {
      q: riwayatFilter.q, kategori: riwayatFilter.kategori,
      dari: riwayatFilter.dari, sampai: riwayatFilter.sampai,
      basis: riwayatFilter.basis, page: riwayatFilter.page
    });
  }catch(e){ tampilGalat(e); return; }

  // Dropdown kategori diisi dari server, sama sumbernya dengan dashboard.
  const selKat = $("rwKategori");
  if(selKat && d.kategori_options){
    const isi = ['Semua'].concat(d.kategori_options)
      .map(k => '<option value="' + esc(k) + '">' + esc(k === "Semua" ? "Semua kategori" : k) + '</option>').join("");
    if(selKat.innerHTML !== isi){
      selKat.innerHTML = isi;
      selKat.value = riwayatFilter.kategori;
    }
  }

  // Tautan unduh mengikuti penyaringan yang sedang aktif.
  const unduh = $("rwUnduh");
  if(unduh){
    unduh.href = "api/export/pdf.php?jenis=riwayat"
      + "&q=" + encodeURIComponent(riwayatFilter.q)
      + "&kategori=" + encodeURIComponent(riwayatFilter.kategori)
      + "&basis=" + encodeURIComponent(riwayatFilter.basis)
      + "&dari=" + encodeURIComponent(riwayatFilter.dari)
      + "&sampai=" + encodeURIComponent(riwayatFilter.sampai);
  }

  /* Pilihan "sejak opname terakhir" hanya ditawarkan bila memang ada opname
   * yang sudah ditutup — menawarkan patokan yang tidak ada hanya menghasilkan
   * tampilan yang diam-diam kembali ke "sejak awal". */
  const selBasis = $("rwBasis");
  if(selBasis) selBasis.disabled = !d.ada_opname;

  /* Patokannya disebut apa adanya, dari jawaban server — bukan disusun ulang
   * di layar. Kalau servernya memakai sesi yang berbeda (misal ada opname baru
   * ditutup), labelnya ikut berubah sendiri. */
  const patokan = $("rwPatokan");
  if(patokan){
    if(d.basis === "opname" && d.opname){
      patokan.innerHTML = '<div class="info-box"><b>Stok awal = keadaan saat opname '
        + esc(d.opname.periode || d.opname.nama) + ' ditutup</b> ('
        + esc(fmtDate(d.opname.tanggal)) + '). Kolom masuk dan keluar hanya menghitung '
        + 'pergerakan sejak ' + esc(fmtDate(d.dari)) + '. '
        + 'Tidak ada transaksi yang dihapus — yang berubah hanya dari mana hitungannya '
        + 'berangkat, jadi kolom Stok akhir tetap sama dengan stok yang berlaku sekarang.</div>';
    }else if(selBasis && selBasis.disabled){
      patokan.innerHTML = '<div class="info-box">Belum ada laporan stok opname yang ditandai '
        + '<b>selesai</b>, jadi belum ada patokan "sejak opname terakhir". Tutup salah satu '
        + 'laporan opname untuk memakainya.</div>';
    }else{
      patokan.innerHTML = "";
    }
  }

  const ringkas = $("rwRingkas");
  if(ringkas){
    ringkas.innerHTML =
        statCard({ label:"Barang", nilai:d.total, ikon:"sku", nada:"biru",
                   kaki:riwayatFilter.kategori && riwayatFilter.kategori !== "Semua"
                        ? "kategori " + riwayatFilter.kategori : "seluruh kategori" })
      + statCard({ label:"Stok awal", nilai:d.total_awal, ikon:"unit", nada:"",
                   kaki:riwayatFilter.dari ? "posisi sebelum " + fmtDate(riwayatFilter.dari) : "stok awal master" })
      + statCard({ label:"Stok masuk", nilai:d.total_masuk, ikon:"tag", nada:"safe", tone:"safe",
                   kaki:"unit diterima" })
      + statCard({ label:"Stok keluar", nilai:d.total_keluar, ikon:"alert", nada:"danger", tone:"danger",
                   kaki:"unit dikeluarkan" })
      + statCard({ label:"Stok akhir", nilai:d.total_akhir, ikon:"unit", nada:"biru",
                   kaki:"posisi setelah periode" });
    ringkas.querySelectorAll(".stat-value[data-nilai]").forEach(n =>
      Grafik.angkaNaik(n, Number(n.getAttribute("data-nilai"))));
  }

  let baris = d.rows.map(r =>
    '<tr>'
    + '<td class="mono" style="font-size:11px; color:var(--slateLo)">' + esc(r.sku || "-") + '</td>'
    + '<td><div class="item-name">' + esc(r.nama) + '</div>'
      + '<div class="item-sub">' + esc(r.barcode) + '</div></td>'
    + '<td>' + (r.kategori
        ? '<span class="badge netral">' + esc(r.kategori) + '</span>'
        : '<span style="color:var(--slateLo); font-size:11px">-</span>') + '</td>'
    + '<td class="num">' + fmtNum(r.stok_awal) + '</td>'
    + '<td class="num" style="font-weight:700; color:var(--safe)">'
      + (r.masuk > 0 ? "+" + fmtNum(r.masuk) : '<span style="color:var(--lineStrong); font-weight:400">—</span>') + '</td>'
    + '<td class="num" style="font-weight:700; color:var(--danger)">'
      + (r.keluar > 0 ? "-" + fmtNum(r.keluar) : '<span style="color:var(--lineStrong); font-weight:400">—</span>') + '</td>'
    + '<td class="num"><span class="stok-akhir-num">' + fmtNum(r.stok_akhir) + '</span></td>'
    + '</tr>'
  ).join("");

  if(!d.rows.length){
    baris = '<tr class="empty-row"><td colspan="7">'
      + 'Tidak ada barang pada penyaring ini.</td></tr>';
  }

  wadah.innerHTML =
    '<div class="info-box"><b>Stok awal</b> adalah posisi barang sebelum tanggal mulai; '
    + '<b>stok akhir</b> posisinya setelah seluruh pergerakan pada rentang itu dihitung. '
    + 'Barang yang tidak bergerak tetap ditampilkan — kalau disembunyikan, laporan per '
    + 'kategori jadi tidak lengkap.</div>'
    + '<div class="table-card"><table style="min-width:900px"><thead><tr>'
    + ["SKU","Barang","Kategori","Stok awal","Stok masuk","Stok keluar","Stok akhir"]
        .map((h,i)=>'<th'+(i>=3?' class="num"':'')+'>'+h+'</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + paginationBar(d.total, d.page, d.total_pages, "riwayatGoPage")
    + '</div>';
}

/* ================================================================== */
/* Pertukaran barang                                                  */
/* ================================================================== */
let tukarRows = [];
let tukarFilter = { q:"", dari:"", sampai:"", page:1 };

function renderPertukaran(){
  $("content").innerHTML =
    '<div class="toolbar">'
    + '<div class="search-wrap">' + svgIcon("search")
      + '<input type="text" id="tkCari" placeholder="Cari barcode, nama produk, atau no. pesanan…" oninput="onTukarCari()"></div>'
    + '<div class="daterange">Dari <input type="date" id="tkDari" onchange="onTukarFilter()">'
      + ' s/d <input type="date" id="tkSampai" onchange="onTukarFilter()"></div>'
    + '<button type="button" class="btn ghost" onclick="resetTukar()">' + svgIcon("x") + 'Reset</button>'
    + '<a class="btn ghost" id="tkUnduh" href="api/export/pdf.php?jenis=pertukaran">' + svgIcon("download") + 'Unduh PDF</a>'
    + '</div>'
    + '<div class="stat-row" id="tkRingkas"></div>'
    + '<div id="tkHasil"></div>';
  $("tkCari").value   = tukarFilter.q;
  $("tkDari").value   = tukarFilter.dari;
  $("tkSampai").value = tukarFilter.sampai;
  refreshPertukaran();
}

const onTukarCari = debounce(function(){
  tukarFilter.q = $("tkCari").value;
  tukarFilter.page = 1;
  refreshPertukaran();
}, 300);

function onTukarFilter(){
  tukarFilter.q      = $("tkCari").value;
  tukarFilter.dari   = $("tkDari").value;
  tukarFilter.sampai = $("tkSampai").value;
  tukarFilter.page   = 1;
  refreshPertukaran();
}

function resetTukar(){
  tukarFilter = { q:"", dari:"", sampai:"", page:1 };
  $("tkCari").value = ""; $("tkDari").value = ""; $("tkSampai").value = "";
  refreshPertukaran();
}

/**
 * Hapus satu catatan pertukaran.
 *
 * Catatan saja: yang menggeser stok adalah baris barang keluarnya, dan itu
 * tidak disentuh. Dipakai membersihkan pertukaran yang memang salah dicatat.
 */
async function hapusPertukaran(id){
  const r = (tukarRows || []).find(x => x.id === id);
  const ok = await konfirmasi(
    "Hapus catatan pertukaran ini?",
    (r ? '"' + (r.nama_lama || "-") + '" → "' + (r.nama_baru || "-") + '". ' : "")
      + "Stok tidak berubah: yang memotong stok adalah baris Barang keluarnya, "
      + "dan baris itu tetap utuh.",
    "Hapus"
  );
  if(!ok) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("pertukaran/delete.php", { id: id });
    setSaveStatus("ok");
    toast(res.pesan || "Catatan pertukaran dihapus.");
    refreshPertukaran();
  }catch(e){ tampilGalat(e); }
}

function tukarGoPage(p){ tukarFilter.page = p; refreshPertukaran(); }

async function refreshPertukaran(){
  const wadah = $("tkHasil");
  if(!wadah) return;

  let d;
  try{
    d = await API.get("pertukaran/list.php", {
      q: tukarFilter.q, dari: tukarFilter.dari,
      sampai: tukarFilter.sampai, page: tukarFilter.page
    });
  }catch(e){ tampilGalat(e); return; }

  // Disimpan supaya dialog konfirmasi penghapusan bisa menyebut produknya.
  tukarRows = d.rows;

  const unduh = $("tkUnduh");
  if(unduh){
    unduh.href = "api/export/pdf.php?jenis=pertukaran"
      + "&q=" + encodeURIComponent(tukarFilter.q)
      + "&dari=" + encodeURIComponent(tukarFilter.dari)
      + "&sampai=" + encodeURIComponent(tukarFilter.sampai);
  }

  const ringkas = $("tkRingkas");
  if(ringkas){
    ringkas.innerHTML =
        statCard({ label:"Pertukaran", nilai:d.total, ikon:"tag", nada:"amber",
                   kaki:"baris yang ditukar" })
      + statCard({ label:"Unit berpindah", nilai:d.total_unit, ikon:"unit", nada:"biru",
                   kaki:"pcs pindah produk" });
    ringkas.querySelectorAll(".stat-value[data-nilai]").forEach(n =>
      Grafik.angkaNaik(n, Number(n.getAttribute("data-nilai"))));
  }

  const labelAlasan = { barcode:"Barcode", sku:"SKU", keduanya:"Barcode & SKU" };

  let baris = d.rows.map(r =>
    '<tr>'
    + '<td style="white-space:nowrap">' + fmtDate(r.tanggal) + '</td>'
    + '<td><div class="item-name" style="color:var(--danger)">' + esc(r.nama_lama || "(tanpa nama)") + '</div>'
      + '<div class="item-sub">' + esc(r.barcode_lama || "-")
      + (r.sku_lama ? ' · ' + esc(r.sku_lama) : '') + '</div></td>'
    + '<td class="num" style="color:var(--slateLo)">' + svgIcon("tukar") + '</td>'
    + '<td><div class="item-name" style="color:var(--safe)">' + esc(r.nama_baru || "(tanpa nama)") + '</div>'
      + '<div class="item-sub">' + esc(r.barcode_baru || "-")
      + (r.sku_baru ? ' · ' + esc(r.sku_baru) : '') + '</div></td>'
    + '<td class="num" style="font-weight:700">' + fmtNum(r.jumlah) + '</td>'
    + '<td><span class="badge rendah">' + esc(labelAlasan[r.alasan] || r.alasan) + '</span></td>'
    + '<td class="mono" style="font-size:11px; color:var(--slateLo)">' + esc(r.no_pesanan || "-") + '</td>'
    + '<td style="font-size:11.5px; color:var(--slateLo)">' + esc(r.oleh || "-") + '</td>'
    + (bolehHapus('pertukaran')
        ? '<td class="num" style="white-space:nowrap">'
          + '<button class="icon-btn bahaya" onclick="hapusPertukaran(' + r.id + ')"'
          + ' aria-label="Hapus catatan pertukaran">' + svgIcon("trash") + '</button></td>'
        : '')
    + '</tr>'
  ).join("");

  if(!d.rows.length){
    baris = '<tr class="empty-row"><td colspan="' + (bolehHapus('pertukaran') ? 9 : 8) + '">'
      + 'Belum ada pertukaran produk pada rentang ini.</td></tr>';
  }

  wadah.innerHTML =
    '<div class="info-box">Tercatat di sini ketika admin mengganti barcode atau SKU sebuah baris '
    + 'saat meninjau impor PDF, sehingga stok yang dipotong berpindah ke produk lain.</div>'
    + '<div class="table-card"><table style="min-width:940px"><thead><tr>'
    + ["Tanggal","Produk dari PDF","","Produk pengganti","Qty","Yang diubah","No. Pesanan","Oleh"]
        .concat(bolehHapus('pertukaran')?[""]:[])
        .map((h,i)=>'<th'+(i===4?' class="num"':'')+'>'+esc(h)+'</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + paginationBar(d.total, d.page, d.total_pages, "tukarGoPage")
    + '</div>';
}

/* ================================================================== */
/* Retur barang                                                       */
/* ================================================================== */
let returFilter = { q:"", dari:"", sampai:"", status:"", accurate:"", page:1 };
let editReturId = null;
let returStatusOptions = [];
/* Keterangan mana saja yang mengembalikan barang ke stok. Bentuknya daftar,
 * karena sejak revisi 16 Oktober SELURUH keterangan retur menambah stok —
 * membandingkannya dengan satu nama membuat baris yang sebenarnya menambah
 * stok tergambar seolah belum, dan konfirmasi hapusnya ikut salah. */
let returStatusMasukList = ["Lengkap"];

/* Satu pesanan bisa memuat beberapa produk, masing-masing satu baris di form.
 * Kuncinya tidak pernah dipakai ulang, supaya id elemen baris baru tidak
 * pernah bertabrakan dengan sisa baris yang baru saja dihapus. */
let rtBaris = [];
let rtBarisKey = 0;
/* Sama dengan MAKS_PRODUK_RETUR di api/retur/save.php. Pagarnya tetap di
 * server; yang di sini hanya supaya penolakannya terbaca sebelum dikirim. */
const MAKS_PRODUK_RETUR = 50;

/* CATATAN: dulu ada returIkutStok(status) di sini, dipakai untuk menyimpulkan
 * "stok sudah bertambah" dari nama keterangannya. Itu kesimpulan yang salah —
 * keterangan menyatakan apa yang SEHARUSNYA terjadi, bukan apa yang sudah
 * terjadi — dan menyebabkan ratusan retur digambar "stok bertambah" padahal
 * barang masuknya tidak pernah dibuat. Fungsinya dibuang, bukan diperbaiki,
 * supaya tidak ada yang memakainya lagi untuk pertanyaan itu. Yang menjawab
 * "sudah bertambah atau belum" adalah r.masuk_aktif dari server.
 *
 * returStatusMasukList tetap dipakai, tapi hanya untuk MENERANGKAN aturannya
 * di kotak info — bukan untuk menyimpulkan keadaan satu baris. */

/**
 * Sel penanda "sudah diinput ke Accurate".
 *
 * Accurate adalah pembukuan di luar aplikasi ini, dan returnya dimasukkan ke
 * sana satu per satu. Tanpa penanda, yang sudah dan yang belum hanya dibedakan
 * dari ingatan — jadi barisnya bisa terinput dua kali atau terlewat.
 *
 * Tandanya tidak menyentuh stok sama sekali. Yang menambah stok tetap
 * keterangan returnya.
 */
/* Tiga keadaan penanda Accurate. Angkanya milik basis data; layar bekerja
 * dengan namanya, supaya tidak ada dua pihak yang masing-masing menghafal arti
 * angka 2. Urutannya sengaja belum -> sudah -> tidak: dari yang paling sering
 * ke yang paling jarang. */
const TANDA_ACCURATE = [
  { nilai:0, kode:"belum", label:"Belum",       kelas:"belum_diatur" },
  { nilai:1, kode:"sudah", label:"Sudah",       kelas:"aman" },
  { nilai:2, kode:"tidak", label:"Tidak masuk", kelas:"abai" }
];
function tandaAccurate(nilai){
  return TANDA_ACCURATE.find(t => t.nilai === nilai) || TANDA_ACCURATE[0];
}

/**
 * Kolom Accurate: satu pilihan tiga keadaan.
 *
 * Dulu tombol yang berbalik antara dua keadaan. Pada tiga keadaan, tombol
 * berputar berarti harus menekan dua kali untuk mundur satu langkah — dan
 * setiap langkah di tengahnya tersimpan sebagai tanda yang salah. Jadi di sini
 * pilihannya eksplisit, tapi warnanya tetap ikut keadaannya supaya satu kolom
 * masih terbaca sekilas seperti sebelumnya.
 */
function selAccurate(r){
  const t = tandaAccurate(r.accurate);

  /* Jejak dicatat untuk "sudah" maupun "tidak masuk" — keduanya keputusan
   * seseorang. Hanya "belum" yang berarti belum ada keputusan. */
  const jejak = r.accurate !== 0 && r.accurate_at
    ? '<div class="item-sub" style="font-family:Inter">' + esc(pecahWaktu(r.accurate_at).tgl)
      + (r.accurate_oleh ? ' · ' + esc(r.accurate_oleh) : '') + '</div>'
    : '';

  if(!bolehTulis()){
    return '<span class="badge ' + t.kelas + '">'
      + (t.nilai === 1 ? svgIcon("check") : '') + esc(t.label) + '</span>' + jejak;
  }

  return '<select class="sel-tanda ' + t.kelas + '" onchange="tandaiAccurate(' + r.id + ', this.value)"'
    + ' aria-label="Tanda Accurate untuk ' + esc(r.nama) + '"'
    + ' title="Sudah / belum diinput ke Accurate, atau memang tidak perlu dimasukkan">'
    + TANDA_ACCURATE.map(o => '<option value="' + o.kode + '"'
        + (o.nilai === t.nilai ? ' selected' : '') + '>' + esc(o.label) + '</option>').join("")
    + '</select>' + jejak;
}

/** Tandai satu retur sudah / belum masuk Accurate. */
async function tandaiAccurate(id, tanda){
  setSaveStatus("saving");
  try{
    const res = await API.post("retur/accurate.php", { id: id, tanda: tanda });
    setSaveStatus("ok");
    toast(res.pesan || "Tanda diperbarui.");
    refreshRetur();
  }catch(e){
    tampilGalat(e);
    refreshRetur();   // kembalikan pilihannya ke keadaan yang benar-benar tersimpan
  }
}

/**
 * Jadikan seluruh retur mengembalikan barang ke stok.
 *
 * Seluruh keterangan retur yang aktif ditandai menambah stok, lalu retur yang
 * sudah tercatat disusulkan ke Barang masuk. Dipakai ketika gudang memang
 * ingin semuanya masuk, tanpa membuka Master dan mencentangnya satu per satu.
 *
 * Aman diulang: yang sudah benar tidak disentuh, jadi menekannya dua kali
 * tidak melahirkan baris ganda.
 */
async function masukkanSemuaReturKeStok(){
  const ok = await konfirmasi(
    "Masukkan semua retur ke stok?",
    "Semua keterangan retur akan ditandai mengembalikan barang ke stok, dan "
      + "retur yang sudah tercatat disusulkan ke Barang masuk. "
      + "Bisa dibatalkan per keterangan lewat Master → Keterangan retur.",
    "Ya, masukkan semua"
  );
  if(!ok) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("retur/sinkron_stok.php", { semua_keterangan: true });
    setSaveStatus("ok");
    toast(res.pesan || "Selesai.");
    refreshRetur();
    segarkanDaftarKeterangan();
  }catch(e){ tampilGalat(e); }
}

/**
 * Tandai seluruh baris yang sedang tampil sudah masuk Accurate.
 *
 * Hanya yang berkeadaan "Belum" yang disentuh. Baris "Tidak masuk" adalah
 * keputusan yang sudah diambil — menyapunya jadi "Sudah" di sini akan
 * membatalkan keputusan itu diam-diam, dan orangnya baru tahu saat angkanya
 * tidak cocok dengan Accurate.
 */
async function tandaiAccurateSemua(){
  const belum = returRows.filter(r => r.accurate === 0);
  if(!belum.length){
    const adaTidak = returRows.some(r => r.accurate === 2);
    toast(adaTidak
      ? "Tidak ada lagi yang berkeadaan Belum di halaman ini. Baris \"Tidak masuk\" tidak ikut ditandai."
      : "Semua baris di halaman ini sudah ditandai.", "err");
    return;
  }

  const ok = await konfirmasi(
    "Tandai " + belum.length + " retur sudah masuk Accurate?",
    "Hanya baris berkeadaan \u201cBelum\u201d yang sedang tampil di halaman ini. "
      + "Yang ditandai \u201cTidak masuk\u201d dibiarkan apa adanya, dan stok tidak berubah sama sekali.",
    "Ya, tandai"
  );
  if(!ok) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("retur/accurate.php", { ids: belum.map(r => r.id), tanda: "sudah" });
    setSaveStatus("ok");
    toast(res.pesan || "Tanda diperbarui.");
    refreshRetur();
  }catch(e){ tampilGalat(e); }
}

function renderRetur(){
  const bisaTulis = bolehTulis();

  let html = "";
  if(!bisaTulis){
    html += '<div class="info-box">Akun ini hanya bisa melihat daftar retur.</div>';
  } else if(!bolehUbahCatatan()){
    html += '<div class="info-box">Mencatat retur baru boleh. Mengubah atau menghapus '
      + 'retur yang sudah tercatat hanya bisa dilakukan admin, karena ikut menggeser '
      + 'stok. Salah catat? Catat koreksinya, atau minta admin memperbaikinya.</div>';
  }
  if(bisaTulis){
  /* Tanggal dan nomor pesanan milik SELURUH retur ini; barang, qty, dan
   * keterangannya milik tiap produk. Pembagian itu yang membuat satu pesanan
   * berisi beberapa produk bisa dicatat sekali jalan. */
  html += '<form class="form-card" id="rtForm" onsubmit="submitRetur(event)">'
    + '<div class="form-grid">'
    + '<div><label class="field-label" for="rtTanggal">Tanggal</label>'
      + '<input type="date" id="rtTanggal" value="' + todayISO() + '"></div>'
    + '<div class="span2"><label class="field-label" for="rtNoPesanan">No. pesanan</label>'
      + '<input type="text" id="rtNoPesanan" maxlength="100" placeholder="Contoh: 260504HBRHB311"></div>'
    + '</div>'
    + '<div id="rtBarisWadah"></div>'
    + '<div style="margin:10px 0 14px">'
      + '<button type="button" class="btn ghost" id="rtTambah" onclick="tambahBarisRetur()" '
        + 'title="Catat produk lain pada nomor pesanan yang sama">'
        + svgIcon("plus") + 'Tambah produk</button>'
    + '</div>'
    + '<div style="display:flex; gap:8px;">'
      + '<button type="submit" class="btn" id="rtSubmit">' + svgIcon("plus") + 'Catat retur</button>'
      + '<button type="button" class="btn ghost" id="rtBatal" style="display:none" onclick="batalEditRetur()">'
        + svgIcon("x") + 'Batal</button>'
    + '</div></form>';
  }

  html += '<div class="toolbar">'
    + '<div class="search-wrap">' + svgIcon("search")
      + '<input type="text" id="rtCari" placeholder="Cari no. pesanan, SKU, atau nama produk&hellip;" oninput="onReturCari()"></div>'
    + '<select id="rtFStatus" onchange="onReturFilter()"><option value="">Semua keterangan</option></select>'
    + '<select id="rtFAccurate" onchange="onReturFilter()">'
      + '<option value="">Semua Accurate</option>'
      + TANDA_ACCURATE.map(t => '<option value="' + t.kode + '">' + esc(t.label) + '</option>').join("")
      + '</select>'
    + '<div class="daterange">Dari <input type="date" id="rtDari" onchange="onReturFilter()">'
      + ' s/d <input type="date" id="rtSampai" onchange="onReturFilter()"></div>'
    + '<button type="button" class="btn ghost" onclick="resetRetur()">' + svgIcon("x") + 'Reset</button>'
    + (bolehTulis()
        ? '<button type="button" class="btn ghost" onclick="tandaiAccurateSemua()" '
          + 'title="Tandai seluruh baris di halaman ini sudah diinput ke Accurate">'
          + svgIcon("check") + 'Tandai Accurate</button>'
        : '')
    + (sayaAdmin() && bolehTulis()
        ? '<button type="button" class="btn ghost" onclick="masukkanSemuaReturKeStok()" '
          + 'title="Jadikan semua keterangan retur mengembalikan barang ke stok, '
          + 'lalu susulkan retur yang sudah tercatat">'
          + svgIcon("download") + 'Masukkan semua ke stok</button>'
        : '')
    + '<a class="btn ghost" id="rtUnduh" href="api/export/pdf.php?jenis=retur">' + svgIcon("download") + 'Unduh PDF</a>'
    + '</div>'
    + '<div class="stat-row" id="rtRingkas"></div>'
    + '<div id="rtTautPutus"></div>'
    + '<div id="rtHasil"></div>';

  $("content").innerHTML = html;
  $("rtCari").value      = returFilter.q;
  $("rtFAccurate").value = returFilter.accurate;
  $("rtDari").value      = returFilter.dari;
  $("rtSampai").value    = returFilter.sampai;

  /* Formnya baru saja digambar ulang dari nol, jadi barisnya dimulai dari satu
   * produk kosong. Yang sedang diubah tidak lewat sini: editRetur() menyiapkan
   * barisnya sendiri sesudah ini. */
  if(bisaTulis){
    rtBaris = [barisReturBaru()];
    gambarBarisRetur();
  }

  refreshRetur();
}

/** Satu baris produk kosong. */
function barisReturBaru(){
  rtBarisKey++;
  return { key:rtBarisKey, cari:"", sku:"", barcode:"", nama:"",
           jumlah:1, status:"", keterangan:"" };
}

/**
 * Pindahkan isi kolom yang sedang terlihat ke dalam rtBaris.
 *
 * Wajib dipanggil SEBELUM barisnya digambar ulang. Tanpa ini, menekan "Tambah
 * produk" menghapus semua yang sudah diketik pada produk sebelumnya — nilainya
 * hidup di DOM, dan menggambar ulang berarti membuangnya.
 */
function bacaBarisRetur(){
  rtBaris.forEach(function(b){
    const el = function(n){ return $("rt" + n + "_" + b.key); };
    if(!el("Sku")) return;          // barisnya belum tergambar
    b.cari       = el("Picker").value;
    b.sku        = el("Sku").value.trim();
    b.barcode    = el("Barcode").value.trim();
    b.nama       = el("Nama").value.trim();
    b.jumlah     = Number(el("Jumlah").value);
    b.status     = el("Status").value;
    b.keterangan = el("Ket").value.trim();
  });
}

/** Gambar ulang seluruh baris produk dari rtBaris. */
function gambarBarisRetur(){
  const wadah = $("rtBarisWadah");
  if(!wadah) return;

  /* Nomor dan tombol hapus hanya muncul kalau produknya memang lebih dari
   * satu; pada satu produk keduanya cuma kebisingan. */
  const banyak = rtBaris.length > 1;

  wadah.innerHTML = rtBaris.map(function(b, i){
    const k = b.key;
    return '<div class="produk-baris" id="rtBaris_' + k + '">'
      + (banyak
          ? '<div class="produk-kepala"><span class="produk-no">Produk ' + (i + 1) + '</span>'
            + '<button type="button" class="icon-btn bahaya" onclick="hapusBarisRetur(' + k + ')"'
            + ' aria-label="Hapus produk ' + (i + 1) + ' dari retur ini">' + svgIcon("trash") + '</button></div>'
          : '')
      + '<div class="form-grid">'
      + '<div class="span2 picker-wrap"><label class="field-label" for="rtPicker_' + k + '">Cari barang (nama / SKU / barcode)</label>'
        + '<input type="text" id="rtPicker_' + k + '" placeholder="Ketik nama, SKU, atau barcode&hellip;" autocomplete="off"'
          + ' value="' + esc(b.cari) + '" oninput="onReturPicker(' + k + ')" onfocus="onReturPicker(' + k + ')">'
        + '<div id="rtPickerList_' + k + '" class="picker-list" style="display:none"></div></div>'
      + '<div><label class="field-label" for="rtSku_' + k + '">SKU</label>'
        + '<input type="text" id="rtSku_' + k + '" class="mono" maxlength="50" value="' + esc(b.sku) + '" placeholder="Contoh: AV-0063"></div>'
      + '<div><label class="field-label" for="rtBarcode_' + k + '">Barcode</label>'
        + '<input type="text" id="rtBarcode_' + k + '" class="mono" maxlength="50" value="' + esc(b.barcode) + '" placeholder="Opsional"></div>'
      + '<div class="span2"><label class="field-label" for="rtNama_' + k + '">Nama produk</label>'
        + '<input type="text" id="rtNama_' + k + '" maxlength="255" value="' + esc(b.nama) + '" placeholder="Terisi sendiri bila barangnya dikenal"></div>'
      + '<div><label class="field-label" for="rtJumlah_' + k + '">Qty</label>'
        + '<input type="number" id="rtJumlah_' + k + '" min="1" value="' + (Number(b.jumlah) || 1) + '"></div>'
      + '<div><label class="field-label" for="rtStatus_' + k + '">Keterangan retur</label>'
        + '<select id="rtStatus_' + k + '"></select></div>'
      + '<div class="span2"><label class="field-label" for="rtKet_' + k + '">Ket.</label>'
        + '<input type="text" id="rtKet_' + k + '" maxlength="255" value="' + esc(b.keterangan) + '" placeholder="Contoh: tidak bisa di proses"></div>'
      + '</div></div>';
  }).join("");

  isiSelectStatusRetur();
}

/**
 * Isi dropdown keterangan tiap baris dari daftar milik server.
 *
 * Dipanggil dua kali: sesudah barisnya digambar (daftarnya mungkin belum tiba)
 * dan sesudah jawaban server masuk. Pilihan yang sudah dipegang baris
 * dikembalikan, supaya menambah produk tidak diam-diam mengubah keterangan
 * produk yang sudah diisi.
 */
function isiSelectStatusRetur(){
  if(!returStatusOptions.length) return;
  const opsi = returStatusOptions.map(function(v){
    return '<option value="' + esc(v) + '">' + esc(v) + '</option>';
  }).join("");

  rtBaris.forEach(function(b){
    const sel = $("rtStatus_" + b.key);
    if(!sel) return;
    if(sel.innerHTML !== opsi) sel.innerHTML = opsi;
    if(b.status && returStatusOptions.indexOf(b.status) >= 0){
      sel.value = b.status;
    }else{
      // Belum pernah dipilih: yang terpakai pilihan pertama, dan keadaannya
      // disamakan supaya tidak ada selisih antara layar dan rtBaris.
      sel.value = returStatusOptions[0];
      b.status  = returStatusOptions[0];
    }
  });
}

/** Tambah satu baris produk pada pesanan yang sedang dicatat. */
function tambahBarisRetur(){
  if(rtBaris.length >= MAKS_PRODUK_RETUR){
    toast("Maksimal " + MAKS_PRODUK_RETUR + " produk dalam satu kali simpan. "
      + "Simpan dulu yang ini, lalu catat sisanya dengan nomor pesanan yang sama.", "err");
    return;
  }
  bacaBarisRetur();

  const b = barisReturBaru();
  /* Keterangan retur baris terakhir diwarisi: dalam satu pesanan alasannya
   * biasanya sama, dan memilih ulang hal yang sama pada tiap produk hanya
   * menambah langkah. Tetap bisa diganti per baris. */
  const akhir = rtBaris[rtBaris.length - 1];
  if(akhir) b.status = akhir.status;

  rtBaris.push(b);
  gambarBarisRetur();

  const fokus = $("rtPicker_" + b.key);
  if(fokus) fokus.focus();
}

/** Buang satu baris produk. Produk terakhir tidak bisa dibuang. */
function hapusBarisRetur(key){
  if(rtBaris.length <= 1) return;
  bacaBarisRetur();
  rtBaris = rtBaris.filter(function(b){ return b.key !== key; });
  gambarBarisRetur();
}

/** Bawa perhatian ke baris yang ditolak validasi. */
function fokusBarisRetur(i){
  const b = rtBaris[i];
  const el = b ? $("rtPicker_" + b.key) : null;
  if(!el) return;
  el.focus();
  el.scrollIntoView({ behavior:"smooth", block:"center" });
}

/* Satu pengatur waktu dipakai bersama seluruh baris. Itu memang cukup: yang
 * diketik hanya satu baris pada satu saat, dan hasilnya dikembalikan ke baris
 * yang benar lewat kuncinya, bukan lewat baris yang kebetulan terakhir. */
const onReturPicker = debounce(async function(key){
  const el = $("rtPicker_" + key), listEl = $("rtPickerList_" + key);
  if(!el || !listEl) return;
  const q = el.value.trim();
  if(!q){ listEl.style.display = "none"; listEl.innerHTML = ""; return; }

  let data;
  try{ data = await API.masterPick(q); }catch(e){ return; }
  if(el.value.trim() !== q) return;   // ketikan sudah berubah saat respons tiba

  if(!data.rows.length){
    listEl.innerHTML = '<div class="picker-item">Tidak ditemukan — isi manual di bawah.</div>';
    listEl.style.display = "block";
    return;
  }
  listEl.innerHTML = data.rows.map(m =>
    '<div class="picker-item" data-key="' + key + '" data-bc="' + esc(m.barcode) + '"'
    + ' data-sku="' + esc(m.sku || "") + '"'
    + ' data-nama="' + esc(m.nama) + '" onclick="pilihBarangRetur(this)">'
    + '<div>' + esc(m.nama) + '</div>'
    + '<div class="sub">' + esc(m.sku || "-") + ' · ' + esc(m.barcode) + '</div></div>'
  ).join("");
  listEl.style.display = "block";
}, 250);

function pilihBarangRetur(el){
  const k = el.getAttribute("data-key");
  const nama = el.getAttribute("data-nama") || "";
  $("rtBarcode_" + k).value = el.getAttribute("data-bc") || "";
  $("rtSku_" + k).value     = el.getAttribute("data-sku") || "";
  $("rtNama_" + k).value    = nama;
  $("rtPicker_" + k).value  = nama;
  $("rtPickerList_" + k).style.display = "none";
}

const onReturCari = debounce(function(){
  returFilter.q = $("rtCari").value;
  returFilter.page = 1;
  refreshRetur();
}, 300);

function onReturFilter(){
  returFilter.q        = $("rtCari").value;
  returFilter.status   = $("rtFStatus").value;
  returFilter.accurate = $("rtFAccurate").value;
  returFilter.dari     = $("rtDari").value;
  returFilter.sampai   = $("rtSampai").value;
  returFilter.page     = 1;
  refreshRetur();
}

function resetRetur(){
  returFilter = { q:"", dari:"", sampai:"", status:"", accurate:"", page:1 };
  $("rtCari").value = ""; $("rtFStatus").value = "";
  $("rtFAccurate").value = "";
  $("rtDari").value = ""; $("rtSampai").value = "";
  refreshRetur();
}

function returGoPage(p){ returFilter.page = p; refreshRetur(); }

async function refreshRetur(){
  const wadah = $("rtHasil");
  if(!wadah) return;

  let d;
  try{
    d = await API.get("retur/list.php", {
      q: returFilter.q, status: returFilter.status, accurate: returFilter.accurate,
      dari: returFilter.dari, sampai: returFilter.sampai, page: returFilter.page
    });
  }catch(e){ tampilGalat(e); return; }

  // Pilihan status datang dari server supaya layar dan validasi tak pernah beda.
  if(Array.isArray(d.status_masuk_list)) returStatusMasukList = d.status_masuk_list;
  if(d.status_options && d.status_options.length){
    returStatusOptions = d.status_options;
    isiSelectStatusRetur();
    const fs = $("rtFStatus");
    if(fs && fs.options.length <= 1){
      fs.innerHTML = '<option value="">Semua keterangan</option>'
        + returStatusOptions.map(v => '<option value="' + esc(v) + '">' + esc(v) + '</option>').join("");
      fs.value = returFilter.status;
    }
  }

  const unduh = $("rtUnduh");
  if(unduh){
    unduh.href = "api/export/pdf.php?jenis=retur"
      + "&q=" + encodeURIComponent(returFilter.q)
      + "&status=" + encodeURIComponent(returFilter.status)
      + "&accurate=" + encodeURIComponent(returFilter.accurate)
      + "&dari=" + encodeURIComponent(returFilter.dari)
      + "&sampai=" + encodeURIComponent(returFilter.sampai);
  }

  /* Keempat angka ini dihitung atas hasil penyaring, bukan seluruh retur.
   * Tanpa diberi tahu, "Sudah masuk stok 0" terbaca seolah tidak ada satu pun
   * retur yang pernah menambah stok, padahal yang sedang tampil memang hanya
   * yang belum selesai. */
  const penyaringAktif = [];
  if(returFilter.status)   penyaringAktif.push('keterangan "' + returFilter.status + '"');
  if(returFilter.accurate){
    const t = TANDA_ACCURATE.find(x => x.kode === returFilter.accurate);
    penyaringAktif.push(t ? 'Accurate "' + t.label + '"' : "penanda Accurate");
  }
  if(returFilter.q)        penyaringAktif.push('pencarian "' + returFilter.q + '"');
  if(returFilter.dari || returFilter.sampai){
    penyaringAktif.push("tanggal " + (returFilter.dari || "awal") + " s/d " + (returFilter.sampai || "akhir"));
  }

  const ringkas = $("rtRingkas");
  if(ringkas){
    ringkas.innerHTML =
        statCard({ label:"Retur", nilai:d.total, ikon:"tag", nada:"biru",
                   kaki: penyaringAktif.length ? "baris pada penyaring ini" : "baris tercatat" })
      + statCard({ label:"Unit diretur", nilai:d.total_unit, ikon:"unit", nada:"", kaki:"pcs dikembalikan" })
      + statCard({ label:"Sudah masuk stok", nilai:d.unit_ke_stok, ikon:"sku", nada:"safe", tone:"safe",
                   kaki:"pcs yang barang masuknya benar-benar ada" })
      + statCard({ label:"Belum tersusul", nilai:d.unit_belum_tersusul || 0, ikon:"alert",
                   nada:"amber", tone:(d.unit_belum_tersusul ? "amber" : ""),
                   kaki:"pcs seharusnya masuk stok, tapi belum" })
      + statCard({ label:"Belum masuk stok", nilai:d.unit_tertahan, ikon:"kosong", nada:"",
                   kaki:"pcs yang keterangannya memang menahan" })
      + statCard({ label:"Belum ke Accurate", nilai:d.belum_accurate, ikon:"kosong", nada:"",
                   kaki: d.tidak_accurate
                     ? "baris; " + fmtNum(d.tidak_accurate) + " lagi ditandai tidak masuk"
                     : "baris belum diinput ke pembukuan" });
    ringkas.querySelectorAll(".stat-value[data-nilai]").forEach(n =>
      Grafik.angkaNaik(n, Number(n.getAttribute("data-nilai"))));
  }

  /* Retur yang keterangannya mengembalikan barang ke stok tapi barang masuknya
   * tidak pernah dibuat. Disebut apa adanya dan diberi tombolnya, bukan
   * dibiarkan tersembunyi di dalam angka "sudah masuk stok". */
  const peringatanTaut = $("rtTautPutus");
  if(peringatanTaut){
    const n = d.baris_belum_tersusul || 0;
    const lebih = d.baris_kelebihan || 0;
    let isi = "";
    if(n > 0){
      isi = '<b>' + fmtNum(n) + ' baris (' + fmtNum(d.unit_belum_tersusul) + ' pcs) '
        + 'belum benar-benar masuk stok.</b><br>'
        + 'Keterangannya mengembalikan barang ke stok, tapi baris Barang masuknya belum pernah '
        + 'dibuat — biasanya karena returnya dicatat sebelum keterangan itu diubah. '
        + 'Stoknya belum bertambah, dan di Barang masuk memang tidak akan ketemu.'
        + (sayaAdmin() && bolehTulis()
            ? '<br><br><button type="button" class="btn" onclick="masukkanSemuaReturKeStok()">'
              + svgIcon("download") + 'Susulkan sekarang</button>'
            : '<br><br>Minta admin menekan <b>Masukkan semua ke stok</b> untuk menyusulkannya.');
    }else if(lebih > 0){
      isi = '<b>' + fmtNum(lebih) + ' baris menambah stok padahal keterangannya tidak '
        + 'mengembalikan barang ke stok.</b><br>'
        + 'Kebalikan dari yang di atas. Tombol <b>Masukkan semua ke stok</b> menariknya kembali.';
    }
    peringatanTaut.innerHTML = isi ? '<div class="warn-box">' + isi + '</div>' : "";
  }

  const catatan = $("rtCatatanSaring");
  if(catatan){
    catatan.innerHTML = penyaringAktif.length
      ? '<div class="warn-box">Angka di atas hanya menghitung retur yang lolos penyaring '
        + esc(penyaringAktif.join(" + ")) + '. '
        + '<a href="#" onclick="resetRetur(); return false;">Tampilkan semua retur</a>.</div>'
      : "";
  }

  let baris = d.rows.map(r => {
    /* Yang menentukan "stok bertambah" adalah ADA TIDAKNYA baris barang masuk,
     * bukan nama keterangannya. Dulu dibaca dari keterangannya, dan retur yang
     * dicatat sebelum keterangannya diubah tetap digambar "stok bertambah"
     * padahal stoknya tidak pernah naik.
     *
     * masuk_id sendiri tidak cukup: ia sengaja tetap terisi meski barisnya
     * dihapus, supaya baris yang sama bisa dipakai ulang. Karena itu yang
     * dipakai masuk_aktif, yang sudah memeriksa deleted_at di server. */
    const masukStok = r.masuk_aktif === 1;
    const belumTersusul = r.belum_tersusul === 1;
    return '<tr>'
      + '<td style="white-space:nowrap">' + fmtDate(r.tanggal) + '</td>'
      + '<td class="mono" style="font-size:11px">' + esc(r.no_pesanan || "-") + '</td>'
      + '<td class="mono" style="font-size:11px; color:var(--slateLo)">' + esc(r.sku || "-") + '</td>'
      + '<td><div class="item-name">' + esc(r.nama)
        + (r.master_id === null ? '<span class="flag-gen">TAK DIKENAL</span>' : '') + '</div>'
        + '<div class="item-sub">' + esc(r.barcode || "-") + '</div></td>'
      + '<td class="num" style="font-weight:700">' + fmtNum(r.jumlah) + '</td>'
      + '<td><span class="badge ' + (masukStok ? 'aman' : (belumTersusul ? 'rendah' : 'kritis')) + '">'
        + esc(r.status) + '</span>'
        + (masukStok
            ? '<div class="item-sub" style="font-family:Inter">stok bertambah</div>'
            : (belumTersusul
                ? '<div class="item-sub" style="font-family:Inter; color:var(--amber)">'
                  + 'belum masuk stok</div>'
                : ''))
        + '</td>'
      + '<td style="font-size:11.5px; color:var(--slate)">' + esc(r.keterangan || "-") + '</td>'
      + '<td style="white-space:nowrap">' + selAccurate(r) + '</td>'
      + (adaKolomAksi('retur')
          ? '<td class="num" style="white-space:nowrap">'
            + (bolehUbahCatatan()
                ? '<button class="icon-btn" onclick="editRetur(' + r.id + ')" aria-label="Ubah retur">' + svgIcon("edit") + '</button>'
                : '')
            + (bolehHapus('retur')
                ? '<button class="icon-btn bahaya" onclick="hapusRetur(' + r.id + ')" aria-label="Hapus retur">' + svgIcon("trash") + '</button>'
                : '')
            + '</td>'
          : '')
      + '</tr>';
  }).join("");

  if(!d.rows.length){
    baris = '<tr class="empty-row"><td colspan="' + (adaKolomAksi('retur')?9:8) + '">Belum ada retur pada penyaring ini.</td></tr>';
  }

  returRows = d.rows;

  wadah.innerHTML =
    '<div class="info-box">'
    + (returStatusMasukList.length
        ? 'Retur berketerangan <b>' + returStatusMasukList.map(esc).join("</b>, <b>") + '</b> '
          + 'mengembalikan barang ke stok lewat barang masuk "Retur Masuk". '
        : 'Tidak ada keterangan retur yang mengembalikan barang ke stok saat ini. ')
    + 'Pengaturannya di Master &rarr; Keterangan retur. '
    + 'Satu nomor pesanan boleh memuat beberapa produk — tiap produk jadi satu baris di sini, '
    + 'dan bisa punya keterangan sendiri-sendiri.</div>'
    + '<div class="table-card"><table style="min-width:980px"><thead><tr>'
    + ["Tanggal","No. pesanan","SKU","Nama produk","Qty","Keterangan retur","Ket.","Accurate"]
        .concat(adaKolomAksi('retur')?[""]:[])
        .map((h,i)=>'<th'+(i===4?' class="num"':'')+'>'+esc(h)+'</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + paginationBar(d.total, d.page, d.total_pages, "returGoPage")
    + '</div>';
}

let returRows = [];

function editRetur(id){
  const r = returRows.find(x => x.id === id);
  if(!r) return;
  editReturId = id;
  $("rtTanggal").value   = r.tanggal;
  $("rtNoPesanan").value = r.no_pesanan || "";

  /* Baris yang sudah tersimpan berdiri sendiri-sendiri, masing-masing dengan
   * baris barang masuknya; yang diubah selalu satu. Jadi formnya dikembalikan
   * ke satu produk dan "Tambah produk" disembunyikan — kalau dibiarkan, ia
   * terbaca seolah produk bisa diselipkan ke retur yang sudah tercatat,
   * padahal yang terjadi baris baru. */
  rtBaris = [barisReturBaru()];
  const b = rtBaris[0];
  b.cari       = r.nama || "";
  b.sku        = r.sku || "";
  b.barcode    = r.barcode || "";
  b.nama       = r.nama || "";
  b.jumlah     = r.jumlah;
  b.status     = r.status;
  b.keterangan = r.keterangan || "";
  gambarBarisRetur();

  const tambah = $("rtTambah");
  if(tambah) tambah.style.display = "none";

  $("rtSubmit").innerHTML = svgIcon("check") + "Simpan perubahan";
  $("rtBatal").style.display = "";
  $("rtForm").scrollIntoView({ behavior:"smooth", block:"start" });
}

function batalEditRetur(){
  editReturId = null;
  const form = $("rtForm");
  if(form) form.reset();
  $("rtTanggal").value = todayISO();

  rtBaris = [barisReturBaru()];
  gambarBarisRetur();

  const tambah = $("rtTambah");
  if(tambah) tambah.style.display = "";

  $("rtSubmit").innerHTML = svgIcon("plus") + "Catat retur";
  $("rtBatal").style.display = "none";
}

async function submitRetur(e){
  e.preventDefault();
  bacaBarisRetur();

  const items = rtBaris.map(function(b){
    return { sku:b.sku, barcode:b.barcode, nama:b.nama,
             jumlah:Number(b.jumlah), status:b.status, keterangan:b.keterangan };
  });

  /* Yang diperiksa di sini hanya yang bisa dipastikan tanpa bertanya ke
   * server: ada identitas barangnya, dan qty-nya masuk akal. Barang kembar
   * TIDAK diperiksa di sini — kembar tidaknya ditentukan master_id, dan hanya
   * server yang bisa mencarinya. Dua aturan yang mirip tapi tak pernah sama
   * persis justru sumber bug. */
  for(let i = 0; i < items.length; i++){
    const it = items[i];
    const awalan = items.length > 1 ? "Produk " + (i + 1) + ": " : "";
    if(!it.sku && !it.barcode){
      toast(awalan + "Isi SKU atau barcode barangnya dulu.", "err");
      fokusBarisRetur(i);
      return;
    }
    if(!it.jumlah || it.jumlah < 1){
      toast(awalan + "Qty minimal 1.", "err");
      fokusBarisRetur(i);
      return;
    }
  }

  const body = {
    tanggal:    $("rtTanggal").value || todayISO(),
    no_pesanan: $("rtNoPesanan").value.trim(),
    items:      items
  };
  if(editReturId) body.id = editReturId;

  const tombol = $("rtSubmit");
  if(tombol) tombol.disabled = true;
  setSaveStatus("saving");
  try{
    const res = await API.post("retur/save.php", body);
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    (res.peringatan || []).forEach(p => toast(p, "err"));
    batalEditRetur();
    returFilter.page = 1;
    refreshRetur();
  }catch(err){
    tampilGalat(err);
  }finally{
    if(tombol) tombol.disabled = false;
  }
}

async function hapusRetur(id){
  const r = returRows.find(x => x.id === id);
  // Bukti, bukan dugaan: yang menggeser stok hanya baris barang masuk yang ada.
  const ikutStok = r && r.masuk_aktif === 1;
  const ya = await konfirmasi(
    "Hapus retur ini?",
    ikutStok
      ? "Barang masuk yang dihasilkannya ikut dibatalkan, jadi stok berkurang lagi sebanyak "
        + fmtNum(r.jumlah) + " pcs."
      : "Retur ini belum menyentuh stok, jadi tidak ada stok yang berubah.",
    "Hapus"
  );
  if(!ya) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("retur/delete.php", { id:id });
    setSaveStatus("ok");
    toast(res.pesan || "Dihapus.");
    refreshRetur();
  }catch(e){ tampilGalat(e); }
}

/* ================================================================== */
/* Barang deadstok                                                     */
/* ================================================================== */

let dsFilter = { q:"", kategori:"", status:"", dari:"", sampai:"", page:1 };
let dsRows   = [];
let editDsId = null;
/* Daftar pilihannya datang dari server supaya layar dan validasi tidak pernah
 * memegang daftar yang berbeda; nilai di bawah hanya cadangan untuk gambar
 * pertama, sebelum jawaban pertama tiba. */
let dsKategoriOpsi = { rusak:"Barang Rusak", belum_siap:"Barang Belum Siap Jual" };
let dsStatusOpsi   = { tertahan:"Masih tertahan", beres:"Sudah siap jual", dibuang:"Dibuang" };

const DS_KELAS = { tertahan:"rendah", beres:"aman", dibuang:"abai" };

/**
 * Barang yang ADA di gudang tapi TIDAK BISA DIJUAL.
 *
 * Mencatat deadstok sengaja TIDAK mengurangi stok: barangnya masih di rak, dan
 * stok opname menghitung rak. Yang berkurang angka "siap jual", yang dihitung
 * saat ditampilkan. Stok baru benar-benar turun kalau barangnya ditandai
 * dibuang — dan turunnya lewat baris barang keluar biasa, supaya Riwayat,
 * Dashboard, dan opname melihat hal yang sama.
 */
function renderDeadstok(){
  const bisaTulis = bolehTulis();

  let html = "";
  if(!bisaTulis){
    html += '<div class="info-box">Akun ini hanya bisa melihat daftar barang deadstok.</div>';
  } else if(!bolehUbahCatatan()){
    html += '<div class="info-box">Mencatat deadstok baru dan memindahkan keadaannya boleh. '
      + 'Mengubah atau menghapus catatan yang sudah tersimpan hanya bisa dilakukan admin, '
      + 'karena catatan yang sudah ditandai dibuang ikut menggeser stok.</div>';
  }

  if(bisaTulis){
    html += '<form class="form-card" id="dsForm" onsubmit="submitDeadstok(event)">'
      + '<div class="form-grid">'
      + '<div><label class="field-label" for="dsTanggal">Tanggal</label>'
        + '<input type="date" id="dsTanggal" value="' + todayISO() + '"></div>'
      + '<div><label class="field-label" for="dsKategori">Kategori</label>'
        + '<select id="dsKategori"></select></div>'
      + '<div class="span2 picker-wrap"><label class="field-label" for="dsPicker">Cari barang (nama / SKU / barcode)</label>'
        + '<input type="text" id="dsPicker" placeholder="Ketik nama, SKU, atau barcode&hellip;" autocomplete="off"'
          + ' oninput="onDeadstokPicker()" onfocus="onDeadstokPicker()">'
        + '<div id="dsPickerList" class="picker-list" style="display:none"></div></div>'
      + '<div><label class="field-label" for="dsSku">SKU</label>'
        + '<input type="text" id="dsSku" class="mono" maxlength="50" placeholder="Contoh: AV-0063"></div>'
      + '<div><label class="field-label" for="dsBarcode">Barcode</label>'
        + '<input type="text" id="dsBarcode" class="mono" maxlength="50" placeholder="Opsional"></div>'
      + '<div class="span2"><label class="field-label" for="dsNama">Nama produk</label>'
        + '<input type="text" id="dsNama" maxlength="255" placeholder="Terisi sendiri bila barangnya dikenal"></div>'
      + '<div><label class="field-label" for="dsJumlah">Qty</label>'
        + '<input type="number" id="dsJumlah" min="1" value="1"></div>'
      + '<div class="span2"><label class="field-label" for="dsKet">Ket.</label>'
        + '<input type="text" id="dsKet" maxlength="255" placeholder="Contoh: jahitan lepas, belum dilabeli"></div>'
      + '</div>'
      + '<div style="display:flex; gap:8px;">'
        + '<button type="submit" class="btn" id="dsSubmit">' + svgIcon("plus") + 'Catat deadstok</button>'
        + '<button type="button" class="btn ghost" id="dsBatal" style="display:none" onclick="batalEditDeadstok()">'
          + svgIcon("x") + 'Batal</button>'
      + '</div></form>';
  }

  html += '<div class="toolbar">'
    + '<div class="search-wrap">' + svgIcon("search")
      + '<input type="text" id="dsCari" placeholder="Cari nama, SKU, barcode, atau ket.&hellip;" oninput="onDeadstokCari()"></div>'
    + '<select id="dsFKategori" onchange="onDeadstokFilter()"><option value="">Semua kategori</option></select>'
    + '<select id="dsFStatus" onchange="onDeadstokFilter()"><option value="">Semua keadaan</option></select>'
    + '<div class="daterange">Dari <input type="date" id="dsDari" onchange="onDeadstokFilter()">'
      + ' s/d <input type="date" id="dsSampai" onchange="onDeadstokFilter()"></div>'
    + '<button type="button" class="btn ghost" onclick="resetDeadstok()">' + svgIcon("x") + 'Reset</button>'
    + '<a class="btn ghost" id="dsUnduh" href="api/export/pdf.php?jenis=deadstok">'
      + svgIcon("download") + 'Unduh PDF</a>'
    + '</div>'
    + '<div class="stat-row" id="dsRingkas"></div>'
    + '<div id="dsHasil"></div>';

  $("content").innerHTML = html;
  isiPilihanDeadstok();
  $("dsCari").value   = dsFilter.q;
  $("dsDari").value   = dsFilter.dari;
  $("dsSampai").value = dsFilter.sampai;
  refreshDeadstok();
}

/** Isi ketiga dropdown dari daftar milik server. */
function isiPilihanDeadstok(){
  const opsi = (peta) => Object.keys(peta).map(k =>
    '<option value="' + esc(k) + '">' + esc(peta[k]) + '</option>').join("");

  const form = $("dsKategori");
  if(form){
    form.innerHTML = opsi(dsKategoriOpsi);
    form.value = dsFilter.kategori || Object.keys(dsKategoriOpsi)[0];
  }
  const fk = $("dsFKategori");
  if(fk){
    fk.innerHTML = '<option value="">Semua kategori</option>' + opsi(dsKategoriOpsi);
    fk.value = dsFilter.kategori;
  }
  const fs = $("dsFStatus");
  if(fs){
    fs.innerHTML = '<option value="">Semua keadaan</option>' + opsi(dsStatusOpsi);
    fs.value = dsFilter.status;
  }
}

const onDeadstokPicker = debounce(async function(){
  const el = $("dsPicker"), listEl = $("dsPickerList");
  if(!el || !listEl) return;
  const q = el.value.trim();
  if(!q){ listEl.style.display = "none"; listEl.innerHTML = ""; return; }

  let data;
  try{ data = await API.masterPick(q); }catch(e){ return; }
  if(el.value.trim() !== q) return;   // ketikan sudah berubah saat respons tiba

  if(!data.rows.length){
    listEl.innerHTML = '<div class="picker-item">Tidak ditemukan — isi manual di bawah.</div>';
    listEl.style.display = "block";
    return;
  }
  listEl.innerHTML = data.rows.map(m =>
    '<div class="picker-item" data-bc="' + esc(m.barcode) + '" data-sku="' + esc(m.sku || "") + '"'
    + ' data-nama="' + esc(m.nama) + '" onclick="pilihBarangDeadstok(this)">'
    + '<div>' + esc(m.nama) + '</div>'
    + '<div class="sub">' + esc(m.sku || "-") + ' · ' + esc(m.barcode) + '</div></div>'
  ).join("");
  listEl.style.display = "block";
}, 250);

function pilihBarangDeadstok(el){
  const nama = el.getAttribute("data-nama") || "";
  $("dsBarcode").value = el.getAttribute("data-bc") || "";
  $("dsSku").value     = el.getAttribute("data-sku") || "";
  $("dsNama").value    = nama;
  $("dsPicker").value  = nama;
  $("dsPickerList").style.display = "none";
}

const onDeadstokCari = debounce(function(){
  dsFilter.q = $("dsCari").value;
  dsFilter.page = 1;
  refreshDeadstok();
}, 300);

function onDeadstokFilter(){
  dsFilter.q        = $("dsCari").value;
  dsFilter.kategori = $("dsFKategori").value;
  dsFilter.status   = $("dsFStatus").value;
  dsFilter.dari     = $("dsDari").value;
  dsFilter.sampai   = $("dsSampai").value;
  dsFilter.page     = 1;
  refreshDeadstok();
}

function resetDeadstok(){
  dsFilter = { q:"", kategori:"", status:"", dari:"", sampai:"", page:1 };
  $("dsCari").value = ""; $("dsFKategori").value = ""; $("dsFStatus").value = "";
  $("dsDari").value = ""; $("dsSampai").value = "";
  refreshDeadstok();
}

function dsGoPage(p){ dsFilter.page = p; refreshDeadstok(); }

async function refreshDeadstok(){
  const wadah = $("dsHasil");
  if(!wadah) return;

  let d;
  try{
    d = await API.get("deadstok/list.php", {
      q: dsFilter.q, kategori: dsFilter.kategori, status: dsFilter.status,
      dari: dsFilter.dari, sampai: dsFilter.sampai, page: dsFilter.page
    });
  }catch(e){
    tampilGalat(e);
    wadah.innerHTML = '<div class="warn-box"><b>Data tidak bisa dimuat.</b><br>'
      + esc(rapikanPesanGalat(e)) + rincianGalat(e) + '</div>';
    return;
  }

  if(d.kategori_options) dsKategoriOpsi = d.kategori_options;
  if(d.status_options)   dsStatusOpsi   = d.status_options;
  isiPilihanDeadstok();

  dsRows = d.rows;
  const unduh = $("dsUnduh");
  if(unduh){
    unduh.href = "api/export/pdf.php?jenis=deadstok"
      + "&q=" + encodeURIComponent(dsFilter.q)
      + "&kategori=" + encodeURIComponent(dsFilter.kategori)
      + "&status=" + encodeURIComponent(dsFilter.status)
      + "&dari=" + encodeURIComponent(dsFilter.dari)
      + "&sampai=" + encodeURIComponent(dsFilter.sampai);
  }

  const ringkas = $("dsRingkas");
  if(ringkas){
    ringkas.innerHTML =
        statCard({ label:"Tertahan", nilai:d.unit_tertahan, ikon:"alert", nada:"amber",
                   kaki:"pcs tidak bisa dijual sekarang" })
      + statCard({ label:"Barang Rusak", nilai:d.unit_rusak, ikon:"alert", nada:"",
                   kaki:"pcs masih tertahan" })
      + statCard({ label:"Belum Siap Jual", nilai:d.unit_belum_siap, ikon:"kosong", nada:"",
                   kaki:"pcs masih tertahan" })
      + statCard({ label:"Sudah siap jual", nilai:d.unit_beres, ikon:"sku", nada:"safe", tone:"safe",
                   kaki:"pcs sudah kembali bisa dijual" })
      + statCard({ label:"Dibuang", nilai:d.unit_dibuang, ikon:"trash", nada:"",
                   kaki:"pcs sudah keluar dari stok" });
    ringkas.querySelectorAll(".stat-value[data-nilai]").forEach(n =>
      Grafik.angkaNaik(n, Number(n.getAttribute("data-nilai"))));
  }

  const bisaTulis = bolehTulis();

  let baris = d.rows.map(r => {
    const kelas = DS_KELAS[r.status] || "belum_diatur";
    const jejak = r.status !== "tertahan" && r.selesai_at
      ? '<div class="item-sub" style="font-family:Inter">' + esc(pecahWaktu(r.selesai_at).tgl)
        + (r.selesai_oleh ? ' · ' + esc(r.selesai_oleh) : '') + '</div>'
      : '';

    return '<tr>'
      + '<td style="white-space:nowrap">' + fmtDate(r.tanggal) + '</td>'
      + '<td class="mono" style="font-size:11px; color:var(--slateLo)">' + esc(r.sku || "-") + '</td>'
      + '<td><div class="item-name">' + esc(r.nama)
        + (r.master_id === null ? '<span class="flag-gen">TAK DIKENAL</span>' : '') + '</div>'
        + '<div class="item-sub">' + esc(r.barcode || "-") + '</div></td>'
      + '<td><span class="badge ' + (r.kategori === "rusak" ? "kritis" : "netral") + '">'
        + esc(dsKategoriOpsi[r.kategori] || r.kategori) + '</span></td>'
      + '<td class="num" style="font-weight:700">' + fmtNum(r.jumlah) + '</td>'
      /* Stok dan siap jual ditaruh bersebelahan dengan sengaja: selisih
       * keduanya persis yang dijelaskan layar ini. */
      + '<td class="num" style="color:var(--slateLo)">' + (r.stok_akhir === null ? '-' : fmtNum(r.stok_akhir)) + '</td>'
      + '<td class="num" style="font-weight:700'
        + (r.siap !== null && r.siap < 0 ? '; color:var(--danger)' : '') + '">'
        + (r.siap === null ? '-' : fmtNum(r.siap)) + '</td>'
      + '<td>' + (bisaTulis
          ? '<select class="sel-tanda ' + kelas + '" onchange="pindahDeadstok(' + r.id + ', this.value)"'
            + ' aria-label="Keadaan deadstok ' + esc(r.nama) + '">'
            + Object.keys(dsStatusOpsi).map(k => '<option value="' + esc(k) + '"'
                + (k === r.status ? ' selected' : '') + '>' + esc(dsStatusOpsi[k]) + '</option>').join("")
            + '</select>'
          : '<span class="badge ' + kelas + '">' + esc(dsStatusOpsi[r.status] || r.status) + '</span>')
        + jejak + '</td>'
      + '<td style="font-size:11.5px; color:var(--slate)">' + esc(r.keterangan || "-") + '</td>'
      + (adaKolomAksi('deadstok')
          ? '<td class="num" style="white-space:nowrap">'
            + (bolehUbahCatatan()
                ? '<button class="icon-btn" onclick="editDeadstok(' + r.id + ')" aria-label="Ubah catatan deadstok">' + svgIcon("edit") + '</button>'
                : '')
            + (bolehHapus('deadstok')
                ? '<button class="icon-btn bahaya" onclick="hapusDeadstok(' + r.id + ')" aria-label="Hapus catatan deadstok">' + svgIcon("trash") + '</button>'
                : '')
            + '</td>'
          : '')
      + '</tr>';
  }).join("");

  const jmlKolom = adaKolomAksi('deadstok') ? 10 : 9;
  if(!d.rows.length){
    baris = '<tr class="empty-row"><td colspan="' + jmlKolom + '">Belum ada barang deadstok pada penyaring ini.</td></tr>';
  }

  wadah.innerHTML =
    '<div class="info-box">Barang yang <b>ada di gudang tapi tidak bisa dijual</b>. '
    + 'Mencatatnya di sini <b>tidak mengurangi stok</b> — barangnya masih di rak, jadi stok opname '
    + 'harus tetap menemukannya. Yang berkurang kolom <b>siap jual</b>. '
    + 'Stok baru benar-benar turun kalau keadaannya diubah jadi <b>Dibuang</b>, lewat barang keluar '
    + '"' + esc(KET_DEADSTOK_BUANG) + '".</div>'
    + '<div class="table-card"><table style="min-width:1060px"><thead><tr>'
    + ["Tanggal","SKU","Nama produk","Kategori","Qty","Stok","Siap jual","Keadaan","Ket."]
        .concat(adaKolomAksi('deadstok')?[""]:[])
        .map((h,i)=>'<th'+([4,5,6].indexOf(i)>=0?' class="num"':'')+'>'+esc(h)+'</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + paginationBar(d.total, d.page, d.total_pages, "dsGoPage")
    + '</div>';
}

/** Pindahkan keadaan satu baris. Hanya "Dibuang" yang menggerakkan stok. */
async function pindahDeadstok(id, status){
  const r = dsRows.find(x => x.id === id);

  if(status === "dibuang"){
    const ok = await konfirmasi(
      "Tandai dibuang?",
      (r ? '"' + r.nama + '" sebanyak ' + fmtNum(r.jumlah) + ' pcs. ' : "")
        + "Ini SATU-SATUNYA keadaan yang mengurangi stok: akan dibuat satu baris barang keluar "
        + '"' + KET_DEADSTOK_BUANG + '". Bisa dibatalkan dengan mengembalikan keadaannya.',
      "Ya, buang"
    );
    if(!ok){ refreshDeadstok(); return; }   // kembalikan pilihannya
  }

  setSaveStatus("saving");
  try{
    const res = await API.post("deadstok/status.php", { id: id, status: status });
    setSaveStatus("ok");
    toast(res.pesan || "Keadaan diperbarui.");
    (res.peringatan || []).forEach(p => toast(p, "err"));
    refreshDeadstok();
  }catch(e){
    tampilGalat(e);
    refreshDeadstok();   // kembalikan pilihannya ke keadaan yang benar-benar tersimpan
  }
}

function editDeadstok(id){
  const r = dsRows.find(x => x.id === id);
  if(!r) return;
  editDsId = id;
  $("dsTanggal").value  = r.tanggal;
  $("dsKategori").value = r.kategori;
  $("dsSku").value      = r.sku || "";
  $("dsBarcode").value  = r.barcode || "";
  $("dsNama").value     = r.nama || "";
  $("dsPicker").value   = r.nama || "";
  $("dsJumlah").value   = r.jumlah;
  $("dsKet").value      = r.keterangan || "";
  $("dsSubmit").innerHTML = svgIcon("check") + "Simpan perubahan";
  $("dsBatal").style.display = "";
  $("dsForm").scrollIntoView({ behavior:"smooth", block:"start" });
}

function batalEditDeadstok(){
  editDsId = null;
  const form = $("dsForm");
  if(form) form.reset();
  $("dsTanggal").value = todayISO();
  $("dsJumlah").value  = 1;
  $("dsPicker").value  = "";
  isiPilihanDeadstok();
  $("dsSubmit").innerHTML = svgIcon("plus") + "Catat deadstok";
  $("dsBatal").style.display = "none";
}

async function submitDeadstok(e){
  e.preventDefault();
  const body = {
    tanggal:    $("dsTanggal").value || todayISO(),
    kategori:   $("dsKategori").value,
    sku:        $("dsSku").value.trim(),
    barcode:    $("dsBarcode").value.trim(),
    nama:       $("dsNama").value.trim(),
    jumlah:     Number($("dsJumlah").value),
    keterangan: $("dsKet").value.trim()
  };
  if(editDsId) body.id = editDsId;

  if(!body.sku && !body.barcode){
    toast("Isi SKU atau barcode barangnya dulu.", "err");
    return;
  }
  if(!body.jumlah || body.jumlah < 1){
    toast("Qty minimal 1.", "err");
    return;
  }

  const tombol = $("dsSubmit");
  if(tombol) tombol.disabled = true;
  setSaveStatus("saving");
  try{
    const res = await API.post("deadstok/save.php", body);
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    (res.peringatan || []).forEach(p => toast(p, "err"));
    batalEditDeadstok();
    dsFilter.page = 1;
    refreshDeadstok();
  }catch(err){
    tampilGalat(err);
  }finally{
    if(tombol) tombol.disabled = false;
  }
}

async function hapusDeadstok(id){
  const r = dsRows.find(x => x.id === id);
  const ikutStok = r && r.status === "dibuang";

  const ok = await konfirmasi(
    "Hapus catatan deadstok ini?",
    (r ? '"' + r.nama + '" sebanyak ' + fmtNum(r.jumlah) + ' pcs. ' : "")
      + (ikutStok
          ? "Baris barang keluar hasil pembuangannya ikut dihapus, jadi STOK AKAN BERTAMBAH LAGI."
          : "Stok tidak bergerak; yang berubah angka siap jualnya."),
    "Ya, hapus"
  );
  if(!ok) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("deadstok/delete.php", { id: id });
    setSaveStatus("ok");
    toast(res.pesan || "Terhapus.");
    (res.peringatan || []).forEach(p => toast(p, "err"));
    refreshDeadstok();
  }catch(e){ tampilGalat(e); }
}

/* ================================================================== */
/* Laporan stok opname                                                */
/* ================================================================== */
let opnameSesiId = null;                                   // null = daftar sesi
let opnameFilter = { q:"", kategori:"Semua", hanya:"semua", page:1 };
let opnameCariSesi = "";
/* Laporan opname dibuat tiap bulan, jadi daftarnya terus memanjang. Penyaring
 * tanggal dan status menjaga yang dicari tetap bisa ditemukan tanpa membuka
 * halaman demi halaman. */
let opnameSesiFilter = { dari:"", sampai:"", status:"" };
let opnameSesiPage = 1;
// Pilihan penyesuaian datang dari server, sama seperti status retur.
let opnamePenyesuaian = ["Tidak Disesuaikan", "Stok Disesuaikan"];
let opnamePenyesuaianYa = "Stok Disesuaikan";
let opnameRows = [];

function renderOpname(){
  if(opnameSesiId === null) renderOpnameDaftar();
  else renderOpnameDetail();
}

/* --- Daftar sesi --------------------------------------------------- */
function renderOpnameDaftar(){
  const bolehUbah = sayaAdmin() && bolehTulis();
  let html = "";

  if(bolehUbah){
    html += '<form class="form-card" id="opForm" onsubmit="submitOpname(event)">'
      + '<div class="form-grid">'
      + '<div class="span2"><label class="field-label" for="opNama">Nama laporan</label>'
        + '<input type="text" id="opNama" maxlength="150" placeholder="Contoh: LAPORAN STOK OPNAME JUNI 2026" required></div>'
      + '<div><label class="field-label" for="opPeriode">Periode</label>'
        + '<input type="text" id="opPeriode" maxlength="50" placeholder="Contoh: JUNI 2026"></div>'
      + '<div><label class="field-label" for="opTanggal">Tanggal opname</label>'
        + '<input type="date" id="opTanggal" value="' + todayISO() + '"></div>'
      + '<div><label class="field-label" for="opKategori">Kategori</label>'
        + '<select id="opKategori"><option value="">Seluruh kategori</option></select></div>'
      + '<div class="span2"><label class="field-label" for="opCatatan">Catatan</label>'
        + '<input type="text" id="opCatatan" maxlength="255" placeholder="Opsional"></div>'
      + '</div>'
      + '<button type="submit" class="btn" id="opSubmit">' + svgIcon("plus") + 'Buat laporan opname</button>'
      + '</form>';
  }else{
    html += '<div class="info-box">Hanya admin yang bisa membuat laporan opname baru. '
      + 'Laporan yang sudah ada tetap bisa dibuka dan diisi.</div>';
  }

  html += '<div class="toolbar">'
    + '<div class="search-wrap">' + svgIcon("search")
      + '<input type="text" id="opCari" placeholder="Cari nama laporan atau periode&hellip;" oninput="onOpnameCari()"></div>'
    + '<select id="opFStatus" onchange="onOpnameSesiFilter()">'
      + '<option value="">Semua status</option>'
      + '<option value="draft">Masih berjalan</option>'
      + '<option value="selesai">Sudah selesai</option>'
      + '</select>'
    + '<div class="daterange">Dari <input type="date" id="opDari" onchange="onOpnameSesiFilter()">'
      + ' s/d <input type="date" id="opSampai" onchange="onOpnameSesiFilter()"></div>'
    + '<button type="button" class="btn ghost" onclick="resetOpnameSesiFilter()">'
      + svgIcon("x") + 'Reset</button>'
    + '</div>'
    + '<div id="opHasil"></div>';

  $("content").innerHTML = html;
  const c = $("opCari");
  if(c) c.value = opnameCariSesi;
  $("opFStatus").value = opnameSesiFilter.status;
  $("opDari").value    = opnameSesiFilter.dari;
  $("opSampai").value  = opnameSesiFilter.sampai;
  refreshOpnameDaftar();
}

const onOpnameCari = debounce(function(){
  opnameCariSesi = $("opCari").value;
  opnameSesiPage = 1;
  refreshOpnameDaftar();
}, 300);

function onOpnameSesiFilter(){
  opnameSesiFilter.status = $("opFStatus").value;
  opnameSesiFilter.dari   = $("opDari").value;
  opnameSesiFilter.sampai = $("opSampai").value;
  opnameSesiPage = 1;
  refreshOpnameDaftar();
}

function resetOpnameSesiFilter(){
  opnameCariSesi   = "";
  opnameSesiFilter = { dari:"", sampai:"", status:"" };
  opnameSesiPage   = 1;
  if($("opCari"))    $("opCari").value = "";
  if($("opFStatus")) $("opFStatus").value = "";
  if($("opDari"))    $("opDari").value = "";
  if($("opSampai"))  $("opSampai").value = "";
  refreshOpnameDaftar();
}

async function refreshOpnameDaftar(){
  const wadah = $("opHasil");
  if(!wadah) return;

  let d;
  try{ d = await API.get("opname/list.php", {
    q: opnameCariSesi, page: opnameSesiPage,
    dari: opnameSesiFilter.dari, sampai: opnameSesiFilter.sampai,
    status: opnameSesiFilter.status
  }); }
  catch(e){ tampilGalat(e); return; }

  const selKat = $("opKategori");
  if(selKat && selKat.options.length <= 1 && d.kategori_options){
    selKat.innerHTML = '<option value="">Seluruh kategori</option>'
      + d.kategori_options.map(k => '<option value="' + esc(k) + '">' + esc(k) + '</option>').join("");
  }

  let baris = d.rows.map(r => {
    const lengkap = r.jml_item > 0 ? Math.round((r.jml_dicek / r.jml_item) * 100) : 0;
    return '<tr>'
      + '<td><div class="item-name">' + esc(r.nama) + '</div>'
        + '<div class="item-sub" style="font-family:Inter">'
        + (r.periode ? esc(r.periode) + ' · ' : '') + fmtDate(r.tanggal)
        + (r.kategori ? ' · ' + esc(r.kategori) : '') + '</div></td>'
      + '<td class="num">' + fmtNum(r.jml_item) + '</td>'
      + '<td class="num">' + fmtNum(r.jml_dicek) + ' <span style="color:var(--slateLo); font-weight:400">('
        + lengkap + '%)</span></td>'
      + '<td class="num" style="font-weight:700; color:' + (r.jml_selisih > 0 ? 'var(--danger)' : 'var(--slateLo)') + '">'
        + fmtNum(r.jml_selisih) + '</td>'
      + '<td class="num" style="color:' + (r.jml_disesuaikan > 0 ? 'var(--amber)' : 'var(--slateLo)') + '">'
        + fmtNum(r.jml_disesuaikan) + '</td>'
      + '<td>' + (r.status === "selesai"
          ? '<span class="badge aman">' + svgIcon("check") + 'Selesai</span>'
          : '<span class="badge rendah">Draft</span>') + '</td>'
      + '<td style="font-size:11.5px; color:var(--slateLo)">' + esc(r.oleh || "-") + '</td>'
      + '<td class="num" style="white-space:nowrap">'
        + '<button class="btn ghost" onclick="bukaOpname(' + r.id + ')">Buka</button>'
        + (sayaAdmin() && bolehTulis()
            ? '<button class="icon-btn bahaya" onclick="hapusOpname(' + r.id + ')" aria-label="Hapus laporan">'
              + svgIcon("trash") + '</button>'
            : '')
        + '</td>'
      + '</tr>';
  }).join("");

  if(!d.rows.length){
    baris = '<tr class="empty-row"><td colspan="8">'
      + 'Belum ada laporan opname. Buat satu untuk mulai menghitung.</td></tr>';
  }

  wadah.innerHTML =
    '<div class="info-box">Isi laporan dibekukan saat dibuat: kolom <b>stok akhir</b> menyimpan '
    + 'posisi menurut sistem pada tanggal opname, dan tidak ikut berubah oleh transaksi '
    + 'sesudahnya. <b>Selisih barang</b> = stok hitung &minus; stok accurate.</div>'
    + '<div class="table-card"><table style="min-width:900px"><thead><tr>'
    + ["Laporan","Barang","Dicek","Berselisih","Disesuaikan","Status","Dibuat oleh",""]
        .map((h,i)=>'<th'+(i>=1&&i<=4?' class="num"':'')+'>'+esc(h)+'</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + paginationBar(d.total, d.page, d.total_pages, "opnameGoPage")
    + '</div>';
}

function opnameGoPage(p){ opnameSesiPage = p; refreshOpnameDaftar(); }

async function submitOpname(e){
  e.preventDefault();
  const body = {
    nama:     $("opNama").value.trim(),
    periode:  $("opPeriode").value.trim(),
    tanggal:  $("opTanggal").value || todayISO(),
    kategori: $("opKategori").value,
    catatan:  $("opCatatan").value.trim()
  };
  if(!body.nama){ toast("Isi nama laporannya dulu.", "err"); return; }

  const tombol = $("opSubmit");
  if(tombol) tombol.disabled = true;
  setSaveStatus("saving");
  try{
    const res = await API.post("opname/save.php", body);
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    $("opForm").reset();
    $("opTanggal").value = todayISO();
    opnameSesiPage = 1;
    bukaOpname(res.id);
  }catch(err){
    tampilGalat(err);
  }finally{
    if(tombol) tombol.disabled = false;
  }
}

async function hapusOpname(id){
  const ya = await konfirmasi("Hapus laporan opname ini?",
    "Hasil hitungan fisik di dalamnya ikut hilang dari tampilan.", "Hapus");
  if(!ya) return;
  setSaveStatus("saving");
  try{
    const res = await API.post("opname/delete.php", { id:id });
    setSaveStatus("ok");
    toast(res.pesan || "Dihapus.");
    refreshOpnameDaftar();
  }catch(e){ tampilGalat(e); }
}

function bukaOpname(id){
  opnameSesiId = id;
  opnameFilter = { q:"", kategori:"Semua", hanya:"semua", page:1 };
  renderOpnameDetail();
}

function tutupOpname(){
  opnameSesiId = null;
  renderOpnameDaftar();
}

/* --- Isi satu sesi -------------------------------------------------- */
function renderOpnameDetail(){
  $("content").innerHTML =
    '<div id="opKepala"></div>'
    + '<div class="toolbar">'
    + '<button type="button" class="btn ghost" onclick="tutupOpname()">' + svgIcon("x") + 'Kembali</button>'
    + '<div class="search-wrap">' + svgIcon("search")
      + '<input type="text" id="oiCari" placeholder="Cari nama barang atau SKU&hellip;" oninput="onOpnameItemCari()"></div>'
    + '<select id="oiKategori" onchange="onOpnameItemFilter()"><option value="Semua">Semua kategori</option></select>'
    + '<select id="oiHanya" onchange="onOpnameItemFilter()">'
      + '<option value="semua">Semua barang</option>'
      + '<option value="belum">Belum dihitung</option>'
      + '<option value="selisih">Ada selisih (vs stok akhir)</option>'
      + '<option value="disesuaikan">Sudah disesuaikan</option>'
    + '</select>'
    + '<button type="button" class="btn ghost" id="oiMassal" onclick="isiMassalOpname()"'
      + ' title="Isi petugas untuk seluruh baris yang sedang tersaring">'
      + svgIcon("edit") + 'Isi petugas</button>'
    + '<button type="button" class="btn ghost" id="oiCentang" onclick="centangSemuaOpname()"'
      + ' title="Tandai Dicek untuk seluruh baris yang sedang tersaring">'
      + svgIcon("check") + 'Centang semua</button>'
    + '<button type="button" class="btn ghost" id="oiSesuaikan" onclick="sesuaikanSemuaOpname(true)"'
      + ' title="Setel Stok Disesuaikan untuk seluruh baris tersaring yang sudah dihitung">'
      + svgIcon("check") + 'Sesuaikan semua</button>'
    + '<button type="button" class="btn ghost" id="oiBatalSesuai" onclick="sesuaikanSemuaOpname(false)"'
      + ' title="Kembalikan ke Tidak Disesuaikan; koreksi stoknya ikut ditarik">'
      + svgIcon("x") + 'Batal sesuaikan</button>'
    + '<label class="btn ghost" id="oiAccurate" '
      + 'title="Isi kolom Stok accurate dari laporan Accurate — PDF atau ekspor CSV/Excel">'
      + svgIcon("plus") + 'Impor Accurate'
      + '<input type="file" accept="application/pdf,.pdf,.csv,.txt" id="oiAccurateFile"'
      + ' style="display:none" onchange="unggahPdfAccurate(event)"></label>'
    + '<a class="btn ghost" id="oiUnduh" href="#">' + svgIcon("download") + 'Unduh PDF</a>'
    /* Laporan ini memang dibawa ke Excel. Mengubah PDF ke Excel selalu menebak
     * batas kolom — dan tebakannya pernah menaruh kata pertama nama barang di
     * kolom SKU. Berkas ini sudah berkolom sejak awal, jadi tidak ada yang
     * perlu ditebak. */
    + '<a class="btn ghost" id="oiUnduhXls" href="#"'
      + ' title="Berkas CSV yang langsung rapi di Excel — tanpa perlu mengubah PDF">'
      + svgIcon("download") + 'Unduh Excel</a>'
    + '</div>'
    + '<div class="stat-row" id="oiRingkas"></div>'
    + '<div id="oiHasil"></div>';
  $("oiCari").value = opnameFilter.q;
  refreshOpnameDetail();
}

const onOpnameItemCari = debounce(function(){
  opnameFilter.q = $("oiCari").value;
  opnameFilter.page = 1;
  refreshOpnameDetail();
}, 300);

function onOpnameItemFilter(){
  opnameFilter.q        = $("oiCari").value;
  opnameFilter.kategori = $("oiKategori").value;
  opnameFilter.hanya    = $("oiHanya").value;
  opnameFilter.page     = 1;
  refreshOpnameDetail();
}

function opnameItemGoPage(p){ opnameFilter.page = p; refreshOpnameDetail(); }

async function refreshOpnameDetail(){
  const wadah = $("oiHasil");
  if(!wadah) return;

  let d;
  try{
    d = await API.get("opname/detail.php", {
      id: opnameSesiId, q: opnameFilter.q, kategori: opnameFilter.kategori,
      hanya: opnameFilter.hanya, page: opnameFilter.page
    });
  }catch(e){ tampilGalat(e); return; }

  const s = d.sesi;
  // Akun hanya-baca diperlakukan sama seperti sesi yang sudah ditutup:
  // isinya tetap terbaca lengkap, tapi tidak ada yang bisa diubah.
  const terkunci = s.status === "selesai" || !bolehTulis();
  if(Array.isArray(d.penyesuaian_options) && d.penyesuaian_options.length){
    opnamePenyesuaian = d.penyesuaian_options;
  }
  if(d.penyesuaian_ya) opnamePenyesuaianYa = d.penyesuaian_ya;

  const kepala = $("opKepala");
  if(kepala){
    kepala.innerHTML =
      '<div class="panel" style="padding:16px 18px; margin-bottom:14px;">'
      + '<div style="display:flex; align-items:flex-start; gap:14px; flex-wrap:wrap;">'
        + '<div style="flex:1; min-width:220px;">'
          + '<div style="font-family:\'Barlow Condensed\',sans-serif; font-weight:800; font-size:20px; text-transform:uppercase; letter-spacing:.01em;">'
            + esc(s.nama) + '</div>'
          + '<div class="item-sub" style="font-family:Inter; margin-top:4px;">'
            + 'Periode ' + esc(s.periode || fmtDate(s.tanggal))
            + ' · dibuat ' + esc(s.oleh || "-")
            + (s.kategori ? ' · kategori ' + esc(s.kategori) : ' · seluruh kategori')
            + (s.catatan ? ' · ' + esc(s.catatan) : '')
            + '</div>'
        + '</div>'
        + (sayaAdmin() && bolehTulis()
            ? '<button type="button" class="btn ' + (terkunci ? 'ghost' : '') + '" onclick="toggleStatusOpname()">'
              + (terkunci ? svgIcon("edit") + 'Buka kembali' : svgIcon("check") + 'Tandai selesai') + '</button>'
            : '')
      + '</div></div>';
  }

  const selKat = $("oiKategori");
  if(selKat && d.kategori_options){
    const isi = '<option value="Semua">Semua kategori</option>'
      + d.kategori_options.map(k => '<option value="' + esc(k) + '">' + esc(k) + '</option>').join("");
    if(selKat.innerHTML !== isi){
      selKat.innerHTML = isi;
      selKat.value = opnameFilter.kategori;
    }
  }
  const selHanya = $("oiHanya");
  if(selHanya) selHanya.value = opnameFilter.hanya;

  /* Keduanya memakai penyaring yang sama persis, dan di server keduanya
   * memakai query yang sama pula — jadi PDF dan Excel tidak pernah berisi baris
   * yang berbeda untuk sesi yang sama. */
  const saring = "&id=" + encodeURIComponent(opnameSesiId)
    + "&q=" + encodeURIComponent(opnameFilter.q)
    + "&kategori=" + encodeURIComponent(opnameFilter.kategori);
  const unduh = $("oiUnduh");
  if(unduh){
    unduh.href = "api/export/pdf.php?jenis=opname" + saring;
  }
  const unduhXls = $("oiUnduhXls");
  if(unduhXls){
    unduhXls.href = "api/export/csv.php?jenis=opname" + saring;
  }

  const r = d.ringkas;
  const ringkas = $("oiRingkas");
  if(ringkas){
    ringkas.innerHTML =
        statCard({ label:"Barang", nilai:r.jml, ikon:"sku", nada:"biru", kaki:"dalam laporan ini" })
      + statCard({ label:"Sudah dicek", nilai:r.dicek, ikon:"tag", nada:"safe", tone:"safe",
                   kaki:fmtNum(r.belum) + " belum dihitung" })
      + statCard({ label:"Berselisih", nilai:r.beda, ikon:"alert",
                   nada:r.beda > 0 ? "danger" : "", tone:r.beda > 0 ? "danger" : "",
                   kaki:"hitung ≠ stok akhir"
                     + (r.beda_acc ? " · " + fmtNum(r.beda_acc) + " beda vs Accurate" : "") })
      + statCard({ label:"Jumlah selisih", nilai:Math.abs(r.total_selisih), ikon:"unit",
                   nada:r.total_selisih === 0 ? "" : "amber",
                   kaki:r.total_selisih === 0 ? "stok sistem sudah sama dengan rak"
                        : (r.total_selisih > 0 ? "lebih di rak daripada di sistem"
                                               : "kurang di rak daripada di sistem") })
      + statCard({ label:"Disesuaikan", nilai:r.disesuaikan, ikon:"tag",
                   nada:r.disesuaikan > 0 ? "amber" : "",
                   kaki:"stok sudah dibetulkan" });
    ringkas.querySelectorAll(".stat-value[data-nilai]").forEach(n =>
      Grafik.angkaNaik(n, Number(n.getAttribute("data-nilai"))));
  }

  opnameRows = d.rows;
  const mati = terkunci ? " disabled" : "";
  ["oiMassal","oiCentang","oiSesuaikan","oiBatalSesuai"].forEach(id => {
    const b = $(id);
    if(b) b.disabled = terkunci || !bolehTulis();
  });
  const tblAcc = $("oiAccurate");
  if(tblAcc){
    tblAcc.classList.toggle("mati", terkunci);
    const inp = $("oiAccurateFile");
    if(inp) inp.disabled = terkunci;
  }
  let baris = d.rows.map(it =>
    '<tr>'
    /* data-label dipakai tampilan HP: di layar sempit tiap baris jadi kartu,
     * dan label kolomnya diambil dari sini karena kepala tabelnya disembunyikan.
     * Kolom nama diberi kelas khusus supaya jadi judul kartunya. */
    + '<td class="mono kartu-sub" data-label="SKU" style="font-size:11px; color:var(--slateLo)">' + esc(it.sku || "-") + '</td>'
    + '<td class="kartu-judul" data-label=""><div class="item-name">' + esc(it.nama) + '</div>'
      + '<div class="item-sub">' + esc(it.barcode || "-") + '</div></td>'
    /* Stok akhir yang BERLAKU SEKARANG, bukan salinan saat sesi dibuat.
     * Selisih di kolom sebelah dihitung terhadap angka ini, jadi
     * pengurangannya bisa dicocokkan dengan mata. */
    /* Hanya angkanya. Salinan "saat laporan dibuat" pernah disebut di bawahnya
     * dan diminta dihapus: selama laporannya berjalan yang berlaku memang stok
     * terkini, dan sesudah ditutup angka itu sendirilah yang tampil — jadi di
     * kedua keadaan barisan kedua itu hanya menambah keramaian. */
    + '<td class="num" data-label="Stok akhir">' + fmtNum(it.stok_akhir) + '</td>'
    /* Hitungan fisik tetap min=0 — tidak ada rak berisi minus tiga barang. */
    + '<td class="num" data-label="Stok hitung"><input type="number" class="sel-angka" id="oh' + it.id + '" min="0"'
      + ' inputmode="numeric"'
      + ' value="' + (it.stok_hitung === null ? "" : it.stok_hitung) + '"'
      + ' onchange="simpanItemOpname(' + it.id + ')"' + mati + '></td>'
    /* Stok accurate TANPA min: ini salinan saldo dari Accurate, dan saldo
     * pembukuan memang bisa minus. min="0" dulu membuat angka yang benar-benar
     * tertera di sana tidak bisa diketik. */
    + '<td class="num" data-label="Stok accurate"><input type="number" class="sel-angka" id="oa' + it.id + '"'
      + ' inputmode="numeric"'
      + ' value="' + (it.stok_accurate === null ? "" : it.stok_accurate) + '"'
      + ' onchange="simpanItemOpname(' + it.id + ')"' + mati + '></td>'
    + '<td class="num" data-label="Dicek"><input type="checkbox" class="sel-cek" id="oc' + it.id + '"'
      + (it.dicek ? " checked" : "") + ' onchange="simpanItemOpname(' + it.id + ')"' + mati + '></td>'
    + '<td data-label="Petugas"><input type="text" class="sel-petugas" id="op' + it.id + '" maxlength="100"'
      + ' value="' + esc(it.petugas || "") + '" placeholder="Nama"'
      + ' onchange="simpanItemOpname(' + it.id + ')"' + mati + '></td>'
    + '<td data-label="Kategori">' + (it.kategori
        ? '<span class="badge netral">' + esc(it.kategori) + '</span>'
        : '<span style="color:var(--slateLo); font-size:11px">-</span>') + '</td>'
    /* Selisih terhadap STOK AKHIR: inilah yang dikoreksi penyesuaian stok,
     * jadi inilah yang ditampilkan lebih dulu. */
    + '<td class="num" data-label="Selisih"><span id="sel' + it.id + '" class="' + kelasSelisih(it.selisih) + '">'
      + teksSelisih(it.selisih) + '</span>'
      + '<div class="item-sub" style="font-family:Inter">vs stok akhir</div></td>'
    /* Pemeriksaan silang terhadap Accurate, tetap dibawa karena gudang memang
     * memakainya — ada tombol unggah PDF Accurate untuk mengisi kolomnya. */
    + '<td class="num" data-label="Selisih Acc."><span id="selacc' + it.id + '" class="' + kelasSelisih(it.selisih_acc) + '">'
      + teksSelisih(it.selisih_acc) + '</span></td>'
    + '<td data-label="Penyesuaian"><select class="sel-penyesuaian' + (it.disesuaikan ? ' ya' : '') + '" id="oy' + it.id + '"'
      + ' onchange="onPenyesuaianBerubah(' + it.id + ')"' + mati + '>'
      + opnamePenyesuaian.map(v => '<option value="' + esc(v) + '"'
          + (v === it.penyesuaian ? ' selected' : '') + '>' + esc(v) + '</option>').join("")
      + '</select>'
      + '<div class="item-sub" style="font-family:Inter" id="oq' + it.id + '">'
      + teksKoreksi(it) + '</div></td>'
    + '<td data-label="Ket."><input type="text" class="sel-catatan" id="ok' + it.id + '" maxlength="255"'
      + ' value="' + esc(it.catatan || "") + '" placeholder="Ket."'
      + ' onchange="simpanItemOpname(' + it.id + ')"' + mati + '></td>'
    + '</tr>'
  ).join("");

  if(!d.rows.length){
    baris = '<tr class="empty-row"><td colspan="12">Tidak ada barang pada penyaring ini.</td></tr>';
  }

  wadah.innerHTML =
    (!bolehTulis()
      ? '<div class="info-box">Akun ini hanya bisa melihat, jadi angkanya tidak bisa diisi.</div>'
      : terkunci
      ? '<div class="info-box">Laporan ini sudah ditandai <b>selesai</b>, jadi angkanya dikunci. '
        + 'Kolom <b>Stok akhir</b> menunjukkan stok yang dipegang sistem <b>saat laporan ini '
        + 'dibuat</b> — bukan stok hari ini. Itulah angka pembanding hitungan fisiknya, dan '
        + 'karena tidak pernah berubah, laporan ini tetap bisa dipakai menelusuri selisih '
        + 'antarbulan. Buka kembali statusnya bila memang perlu diubah; angkanya akan hidup '
        + 'lagi mengikuti stok terkini.</div>'
      : '<div class="info-box"><b>Selisih = stok hitung &minus; stok akhir</b> — seberapa jauh stok '
        + 'sistem meleset dari kenyataan di rak, dan itu pula yang dibetulkan oleh '
        + '"Stok Disesuaikan". Kolom <b>Selisih Acc.</b> adalah pemeriksaan silang terhadap '
        + 'Accurate (stok hitung &minus; stok accurate), bukan yang menggerakkan koreksi.<br><br>'
        + 'Isi <b>stok hitung</b> dari hasil hitungan fisik dan <b>stok accurate</b> '
        + 'dari catatan Accurate — kolom itu boleh diisi angka minus, karena saldo pembukuan '
        + 'memang bisa minus. Angkanya tersimpan begitu kamu pindah dari kolomnya. '
        + 'Memilih <b>"Stok Disesuaikan"</b> langsung membetulkan stoknya: stok akhir '
        + 'barang itu mengikuti stok hitung, lewat satu baris Barang masuk atau Barang '
        + 'keluar berketerangan "Penyesuaian Opname" — jadi koreksinya ikut terbaca di '
        + 'Riwayat, bukan berubah diam-diam.</div>')
    /* tabel-kartu: di layar sempit tabel ini berubah jadi tumpukan kartu,
     * supaya laporan stok opname bisa diisi langsung dari HP tanpa harus
     * meminta "situs versi desktop" dan mencubit layar. */
    + '<div class="table-card"><table class="tabel-kartu" style="min-width:1320px"><thead><tr>'
    + ["SKU","Nama barang","Stok akhir","Stok hitung","Stok accurate","Dicek","Petugas",
       "Kategori","Selisih","Selisih Acc.","Penyesuaian","Ket."]
        .map((h,i)=>'<th'+((i>=2&&i<=5)||i===8||i===9?' class="num"':'')+'>'+esc(h)+'</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + paginationBar(d.total, d.page, d.total_pages, "opnameItemGoPage")
    + '</div>';
}

function teksSelisih(v){
  if(v === null || v === undefined) return "-";
  return (v > 0 ? "+" : "") + fmtNum(v);
}
function kelasSelisih(v){
  if(v === null || v === undefined || v === 0) return "sel-nol";
  return v > 0 ? "sel-lebih" : "sel-kurang";
}

/* CATATAN: selisih satu baris TIDAK dihitung ulang di layar. Angkanya datang
 * dari server (r.selisih), karena hanya server yang tahu stok yang berlaku
 * sekarang — dan menghitungnya di dua tempat dengan dua rumus yang hampir sama
 * adalah persis cara bug ini lahir. */

/** Keterangan kecil di bawah dropdown penyesuaian. */
function teksKoreksi(it){
  if(!it.disesuaikan) return "";
  if(!it.adj_qty) return "stok sudah sama";
  return "stok " + (it.adj_jenis === "masuk" ? "+" : "-") + fmtNum(it.adj_qty);
}

/**
 * Memilih "Stok Disesuaikan" benar-benar menggeser stok, jadi ditanya dulu.
 * Angkanya disebut supaya keputusannya diambil dengan mata terbuka, bukan
 * dari satu klik dropdown yang tampak seperti label biasa.
 */
async function onPenyesuaianBerubah(id){
  const y = $("oy" + id);
  const h = $("oh" + id);
  if(!y) return;

  if(y.value !== opnamePenyesuaianYa){
    await simpanItemOpname(id);
    return;
  }

  const hitung = h && h.value !== "" ? Number(h.value) : null;
  if(hitung === null){
    toast("Isi stok hitung dulu sebelum menyesuaikan stok baris ini.", "err");
    y.value = opnamePenyesuaian[0];
    return;
  }

  const baris = opnameRows.find(x => x.id === id);
  const nama = baris ? baris.nama : "barang ini";
  // Stok yang berlaku sekarang — itulah yang digeser koreksinya, bukan
  // salinan saat laporan dibuat.
  const kini = baris ? baris.stok_akhir : null;

  const ya = await konfirmasi(
    "Sesuaikan stok " + nama + "?",
    "Stok akhir barang ini akan diubah menjadi " + fmtNum(hitung) + " mengikuti hitungan fisik"
    + (kini !== null ? " (menurut sistem sekarang: " + fmtNum(kini) + ")" : "")
    + ". Koreksinya dicatat sebagai barang masuk atau keluar berketerangan "
    + '"Penyesuaian Opname" dan langsung terlihat di Dashboard dan Riwayat.',
    "Sesuaikan stok"
  );
  if(!ya){
    y.value = opnamePenyesuaian[0];
    return;
  }
  await simpanItemOpname(id);
}

async function simpanItemOpname(id){
  const h = $("oh" + id), a = $("oa" + id), c = $("oc" + id),
        k = $("ok" + id), pg = $("op" + id), y = $("oy" + id);
  if(!h) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("opname/item.php", {
      id: id,
      stok_hitung:   h.value,
      stok_accurate: a ? a.value : "",
      dicek:         c ? c.checked : false,
      petugas:       pg ? pg.value : "",
      penyesuaian:   y ? y.value : "",
      catatan:       k ? k.value : ""
    });
    setSaveStatus("ok");

    const sel = $("sel" + id);
    if(sel){
      sel.textContent = teksSelisih(res.selisih);
      sel.className   = kelasSelisih(res.selisih);
    }
    if(y) y.classList.toggle("ya", !!res.disesuaikan);

    const ket = $("oq" + id);
    if(ket){
      ket.textContent = teksKoreksi({
        disesuaikan: res.disesuaikan, adj_qty: res.adj_qty, adj_jenis: res.adj_jenis
      });
    }
    // Baris tersimpan diperbarui juga, supaya dialog berikutnya menyebut
    // angka yang benar tanpa memuat ulang halaman.
    const baris = opnameRows.find(x => x.id === id);
    if(baris){
      baris.stok_hitung = res.stok_hitung;
      baris.disesuaikan = res.disesuaikan;
      baris.adj_qty     = res.adj_qty;
      baris.adj_jenis   = res.adj_jenis;
    }
    if(res.pesan) toast(res.pesan);
  }catch(e){
    tampilGalat(e);
    // Dropdown dikembalikan ke keadaan tersimpan supaya layarnya tidak
    // menunjukkan sesuatu yang sebenarnya ditolak server.
    const baris = opnameRows.find(x => x.id === id);
    if(y && baris) y.value = baris.disesuaikan ? opnamePenyesuaianYa : opnamePenyesuaian[0];
  }
}

/**
 * Isi petugas untuk seluruh baris yang sedang tersaring.
 *
 * Jumlah barisnya ditanyakan ke server lebih dulu dan disebut di dialog:
 * satu sesi bisa memuat ribuan baris, dan menimpanya tanpa menyebut
 * angkanya membuat orang menekan "ya" tanpa tahu apa yang terjadi.
 */
/** Centang "Dicek" untuk seluruh baris yang sedang tersaring. */
async function centangSemuaOpname(){
  if(!opnameSesiId) return;

  let pra;
  try{
    pra = await API.post("opname/massal.php", {
      id: opnameSesiId, pratinjau: true,
      q: opnameFilter.q, kategori: opnameFilter.kategori, hanya: opnameFilter.hanya
    });
  }catch(e){ tampilGalat(e); return; }

  if(!pra.jumlah){ toast("Tidak ada baris pada penyaring ini.", "err"); return; }

  const ok = await konfirmasi(
    "Centang Dicek untuk " + fmtNum(pra.jumlah) + " baris?",
    "Yang dicentang SELURUH baris yang lolos penyaring sekarang, bukan hanya yang terlihat "
      + "di halaman ini. Tandanya tidak menyentuh stok sama sekali — ia hanya menyatakan "
      + "barisnya sudah didatangi petugas.",
    "Ya, centang"
  );
  if(!ok) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("opname/massal.php", {
      id: opnameSesiId, dicek: true,
      q: opnameFilter.q, kategori: opnameFilter.kategori, hanya: opnameFilter.hanya
    });
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    refreshOpnameDetail();
  }catch(e){ tampilGalat(e); }
}

/**
 * Setel penyesuaian untuk seluruh baris tersaring.
 *
 * Ini SATU-SATUNYA tombol di layar ini yang menggeser stok banyak barang
 * sekaligus, jadi jumlahnya disebut lebih dulu — berapa yang akan disesuaikan
 * dan berapa yang dilewati beserta sebabnya. Menyebut "55 baris" padahal yang
 * berubah 12 berarti orang menyetujui hal yang berbeda dari yang terjadi.
 */
async function sesuaikanSemuaOpname(sesuaikan){
  if(!opnameSesiId) return;

  let pra;
  try{
    pra = await API.post("opname/massal.php", {
      id: opnameSesiId, pratinjau: true, penyesuaian: "x",
      q: opnameFilter.q, kategori: opnameFilter.kategori, hanya: opnameFilter.hanya
    });
  }catch(e){ tampilGalat(e); return; }

  if(!pra.jumlah){ toast("Tidak ada baris pada penyaring ini.", "err"); return; }

  if(sesuaikan && !pra.bisa_sesuai){
    toast("Tidak ada baris yang bisa disesuaikan: isi stok hitungnya dulu.", "err");
    return;
  }
  if(sesuaikan && pra.bisa_sesuai > pra.maks){
    toast("Terlalu banyak sekaligus (" + fmtNum(pra.bisa_sesuai) + " baris, batas "
      + fmtNum(pra.maks) + "). Persempit penyaringnya, misalnya per kategori.", "err");
    return;
  }

  const lewat = [];
  if(pra.lewat_hitung) lewat.push(fmtNum(pra.lewat_hitung) + " belum diisi stok hitungnya");
  if(pra.lewat_master) lewat.push(fmtNum(pra.lewat_master) + " tidak terhubung ke master");

  const ok = sesuaikan
    ? await konfirmasi(
        "Sesuaikan stok " + fmtNum(pra.bisa_sesuai) + " barang?",
        "Stok akhir tiap barang itu akan mengikuti stok hitungnya, lewat baris Barang masuk "
          + "atau Barang keluar berketerangan \u201cPenyesuaian Opname\u201d — jadi koreksinya "
          + "terbaca di Riwayat, bukan berubah diam-diam."
          + (lewat.length ? " Dilewati: " + lewat.join(", ") + "." : "")
          + " Bisa dibatalkan lagi dengan tombol Batal sesuaikan.",
        "Ya, sesuaikan"
      )
    : await konfirmasi(
        "Batalkan penyesuaian " + fmtNum(pra.jumlah) + " baris?",
        "Koreksi stok yang pernah ditulis untuk baris-baris ini ikut ditarik, jadi stoknya "
          + "kembali seperti sebelum disesuaikan.",
        "Ya, batalkan"
      );
  if(!ok) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("opname/massal.php", {
      id: opnameSesiId,
      penyesuaian: sesuaikan ? "Stok Disesuaikan" : "Tidak Disesuaikan",
      q: opnameFilter.q, kategori: opnameFilter.kategori, hanya: opnameFilter.hanya
    });
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    refreshOpnameDetail();
  }catch(e){ tampilGalat(e); }
}

async function isiMassalOpname(){
  const nama = await mintaTeks(
    "Isi petugas",
    "Nama petugas yang menghitung baris-baris ini",
    "", "Lanjut");
  if(nama === null) return;

  let pra;
  try{
    pra = await API.post("opname/massal.php", {
      id: opnameSesiId, pratinjau: true,
      q: opnameFilter.q, kategori: opnameFilter.kategori, hanya: opnameFilter.hanya
    });
  }catch(e){ tampilGalat(e); return; }

  if(!pra.jumlah){
    toast("Tidak ada baris yang cocok dengan penyaring ini.", "err");
    return;
  }

  const ya = await konfirmasi(
    "Isi petugas untuk " + fmtNum(pra.jumlah) + " baris?",
    (nama.trim() === ""
      ? "Kolom petugas pada baris-baris itu akan dikosongkan."
      : 'Kolom petugas pada baris-baris itu akan diisi "' + nama.trim() + '".')
    + " Yang sudah terisi ikut tertimpa.",
    "Isi sekarang"
  );
  if(!ya) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("opname/massal.php", {
      id: opnameSesiId, petugas: nama.trim(),
      q: opnameFilter.q, kategori: opnameFilter.kategori, hanya: opnameFilter.hanya
    });
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    refreshOpnameDetail();
  }catch(e){ tampilGalat(e); }
}

/**
 * Baca PDF "Kuantitas Barang per Gudang" dari Accurate, lalu isikan
 * kuantitasnya ke kolom Stok accurate.
 *
 * PDF-nya dibaca di browser dan yang dikirim ke server hanya pasangan nama
 * + kuantitas. Berkasnya memuat harga pokok tiap barang; tidak ada gunanya
 * menyimpannya di server, jadi tidak diunggah.
 */
async function unggahPdfAccurate(ev){
  const berkas = ev.target.files && ev.target.files[0];
  ev.target.value = "";                     // supaya berkas sama bisa dipilih lagi
  if(!berkas) return;

  const isPdf = berkas.type === "application/pdf" || /\.pdf$/i.test(berkas.name);
  const isCsv = /\.(csv|txt)$/i.test(berkas.name);
  if(!isPdf && !isCsv){
    toast("Berkasnya harus PDF, atau CSV hasil ekspor dari Accurate.", "err");
    return;
  }

  setSaveStatus("saving");
  let hasil;
  try{
    if(isPdf){
      const buf = await berkas.arrayBuffer();
      hasil = await parsePdfAccurate(buf);
    }else{
      /* Ekspor CSV memuat kode barang, dan kode itu dicocokkan persis di
       * server — jauh lebih bisa dipercaya daripada mencocokkan nama, yang
       * gagal begitu ada satu kata berbeda. */
      const csv = AccurateCsv.baca(await berkas.text());
      hasil = { rows: csv.rows, gudang: "", csv: csv };
    }
  }catch(e){
    setSaveStatus("ok");
    toast(e && e.message === "JUDUL_KOLOM_TIDAK_DITEMUKAN"
      ? "Kolom Kuantitas tidak ketemu di PDF ini. Pastikan yang diunggah laporan Kuantitas Barang per Gudang."
      : ((e && e.message) || "Berkasnya tidak bisa dibaca."), "err");
    return;
  }

  if(!hasil.rows.length){
    setSaveStatus("ok");
    toast("Tidak ada baris barang yang terbaca dari berkas ini.", "err");
    return;
  }

  // Pratinjau ke server dulu: pencocokan namanya dilakukan di sana, jadi
  // angka yang disebut di dialog adalah angka yang benar-benar akan dipakai.
  let pra;
  try{
    pra = await API.post("opname/accurate.php", {
      id: opnameSesiId, gudang: hasil.gudang, rows: hasil.rows, pratinjau: true
    });
  }catch(e){ setSaveStatus("ok"); tampilGalat(e); return; }
  setSaveStatus("ok");

  const contoh = (pra.tak_ketemu || []).slice(0, 8);
  const asal = isPdf ? "PDF" : "berkas CSV";
  const isiDialog =
    '<p>Dari <b>' + fmtNum(pra.dibaca) + '</b> baris di ' + asal
      + (hasil.gudang ? ' (gudang <b>' + esc(hasil.gudang) + '</b>)' : '')
      + ', <b>' + fmtNum(pra.cocok) + '</b> cocok dengan barang di laporan ini.</p>'
    /* Seberapa banyak yang cocok lewat KODE, bukan nama. Itu ukuran seberapa
     * bisa dipercaya hasilnya: kode cocok persis, nama bisa salah orang. */
    + (pra.lewat_kode
        ? '<p style="color:var(--safe); font-size:12.5px; margin-top:-4px">'
          + '<b>' + fmtNum(pra.lewat_kode) + '</b> di antaranya cocok lewat kode barang '
          + '— pencocokan persis, bukan tebakan dari nama.</p>'
        : (isCsv
            ? '<p style="color:var(--amber); font-size:12.5px; margin-top:-4px">'
              + 'Tidak ada yang cocok lewat kode barang. Kalau ekspor Accurate-nya '
              + 'disertakan kolom <b>No. Barang</b>, hasilnya jauh lebih bisa dipercaya.</p>'
            : ''))
    + '<div class="rapikan-daftar">'
      + '<div><b>' + fmtNum(pra.cocok) + '</b> baris akan terisi stok accurate-nya'
        + (pra.cocok ? '' : ' — tidak ada yang berubah') + '</div>'
      + (pra.tak_ketemu && pra.tak_ketemu.length
          ? '<div style="margin-top:8px"><b>' + fmtNum(pra.tak_ketemu.length)
            + '</b> nama tidak ketemu di laporan ini:<div class="rapikan-contoh">'
            + contoh.map(n => '<div class="rapikan-lama">' + esc(n) + '</div>').join("")
            + (pra.tak_ketemu.length > contoh.length
                ? '<div style="color:var(--slateLo)">…dan ' + fmtNum(pra.tak_ketemu.length - contoh.length) + ' lagi</div>'
                : '')
            + '</div></div>'
          : '')
      + (pra.ganda && pra.ganda.length
          ? '<div style="margin-top:8px"><b>' + fmtNum(pra.ganda.length) + '</b> nama kembar di laporan ini, '
            + 'dilewati supaya tidak salah barang.</div>'
          : '')
      + (pra.rusak
          ? '<div style="margin-top:8px">' + fmtNum(pra.rusak) + ' baris tidak terbaca angkanya.</div>'
          : '')
      + (hasil.csv && hasil.csv.dilewati
          ? '<div style="margin-top:8px; color:var(--slateLo)">' + fmtNum(hasil.csv.dilewati)
            + ' baris tanpa angka dilewati — biasanya baris subtotal atau judul kelompok.</div>'
          : '')
    + '</div>'
    + '<p style="margin-top:10px; color:var(--slate); font-size:12px;">'
    + (pra.cocok
        ? 'Kolom Stok accurate yang sudah terisi akan tertimpa. Kolom lain tidak disentuh.'
        : (isPdf
            ? 'Nama di atas adalah yang terbaca dari PDF. Kalau isinya tidak seperti nama '
              + 'barang, pembacanya yang meleset — buka <a href="diagnosa-accurate.php" '
              + 'target="_blank">diagnosa-accurate.php</a> lalu kirimkan hasilnya.'
            : 'Nama di atas terbaca dari berkasnya. Kalau barangnya memang ada di laporan '
              + 'ini, kemungkinan namanya berbeda — ekspor ulang dari Accurate beserta '
              + 'kolom <b>No. Barang</b> supaya dicocokkan lewat kode, bukan nama.'))
    + '</p>';

  if(!pra.cocok){
    await konfirmasiIsi("Tidak ada yang cocok", isiDialog, "Tutup");
    return;
  }

  const ya = await konfirmasiIsi(
    "Isi stok accurate dari " + asal + "?", isiDialog, "Isikan " + fmtNum(pra.cocok) + " baris");
  if(!ya) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("opname/accurate.php", {
      id: opnameSesiId, gudang: hasil.gudang, rows: hasil.rows
    });
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    refreshOpnameDetail();
  }catch(e){ tampilGalat(e); }
}

async function toggleStatusOpname(){
  let d;
  try{ d = await API.get("opname/detail.php", { id: opnameSesiId, page: 1 }); }
  catch(e){ tampilGalat(e); return; }

  const s = d.sesi;
  setSaveStatus("saving");
  try{
    await API.post("opname/save.php", {
      id: s.id, nama: s.nama, periode: s.periode, tanggal: s.tanggal,
      catatan: s.catatan, status: s.status === "selesai" ? "draft" : "selesai"
    });
    setSaveStatus("ok");
    refreshOpnameDetail();
  }catch(e){ tampilGalat(e); }
}

/* ================================================================== */
/* Log aktivitas                                                      */
/* ================================================================== */
let logFilter = { q:"", dari:"", sampai:"", aksi:"", entitas:"", user:"", page:1 };
// Pilihan dropdown datang dari server dan hanya memuat nilai yang benar-benar
// ada di log; disimpan agar tidak hilang saat tabel digambar ulang.
let logOpsi = { aksi:[], entitas:[], user:[] };

/** Pecah "YYYY-MM-DD HH:MM:SS" jadi tanggal dan jam siap tampil. */
function pecahWaktu(s){
  if(!s) return { tgl:"-", jam:"" };
  const d = new Date(String(s).replace(" ", "T"));
  if(isNaN(d)) return { tgl:String(s), jam:"" };
  return {
    tgl: d.toLocaleDateString("id-ID", {day:"2-digit", month:"short", year:"numeric"}),
    jam: d.toLocaleTimeString("id-ID", {hour:"2-digit", minute:"2-digit", second:"2-digit"})
  };
}

function opsiSelect(daftar, terpilih, kosong){
  let h = '<option value="">' + esc(kosong) + '</option>';
  daftar.forEach(o => {
    h += '<option value="' + esc(o.nilai) + '"'
       + (String(o.nilai) === String(terpilih) ? ' selected' : '') + '>'
       + esc(o.label) + '</option>';
  });
  return h;
}

function renderAktivitas(){
  $("content").innerHTML =
    '<div class="toolbar">'
    + '<div class="search-wrap">' + svgIcon("search")
      + '<input type="text" id="lgCari" placeholder="Cari nama barang, pengguna, atau no. picking&hellip;" oninput="onLogCari()"></div>'
    + '<select id="lgAksi" onchange="onLogFilter()"><option value="">Semua aksi</option></select>'
    + '<select id="lgModul" onchange="onLogFilter()"><option value="">Semua modul</option></select>'
    + '<select id="lgUser" onchange="onLogFilter()"><option value="">Semua pengguna</option></select>'
    + '<div class="daterange">Dari <input type="date" id="lgDari" onchange="onLogFilter()">'
      + ' s/d <input type="date" id="lgSampai" onchange="onLogFilter()"></div>'
    + '<button type="button" class="btn ghost" onclick="resetLog()">' + svgIcon("x") + 'Reset</button>'
    + '<a class="btn ghost" id="lgUnduh" href="api/export/pdf.php?jenis=aktivitas">' + svgIcon("download") + 'Unduh PDF</a>'
    /* Sapuan per rentang hanya muncul bila akunnya memang boleh. Rentangnya
     * diambil dari kedua kotak tanggal di toolbar ini, jadi yang terhapus
     * persis yang sedang terlihat. */
    + (bolehHapus("aktivitas")
        ? '<button type="button" class="btn ghost bahaya" onclick="hapusLogRentang()">'
          + svgIcon("trash") + 'Hapus rentang tanggal</button>'
        : '')
    + '</div>'
    + '<div class="stat-row" id="lgRingkas"></div>'
    + '<div id="lgGalat"></div>'
    + '<div id="lgHasil"></div>';
  $("lgCari").value   = logFilter.q;
  $("lgDari").value   = logFilter.dari;
  $("lgSampai").value = logFilter.sampai;
  refreshLog();
  refreshGalatSistem();
}

/**
 * Galat server terakhir.
 *
 * Saat sebuah permintaan gagal, layar hanya menyebutkan kode galatnya —
 * pesan aslinya bisa memuat struktur basis data, jadi tidak ditampilkan di
 * sana. Di sinilah kode itu dicocokkan dengan pesannya, tanpa perlu membuka
 * error log hosting yang memang tidak bisa diakses dari aplikasi.
 */
async function refreshGalatSistem(){
  const wadah = $("lgGalat");
  if(!wadah) return;

  let d;
  try{ d = await API.get("sistem/galat.php", { limit: 10 }); }
  catch(e){ wadah.innerHTML = ""; return; }   // bukan galat yang perlu diteriakkan

  if(d.catatan){ wadah.innerHTML = '<div class="info-box">' + esc(d.catatan) + '</div>'; return; }
  if(!d.rows.length){ wadah.innerHTML = ""; return; }

  const baris = d.rows.map(g =>
    '<tr>'
    + '<td class="mono" style="white-space:nowrap">' + esc(g.kode) + '</td>'
    + '<td style="white-space:nowrap">' + esc(pecahWaktu(g.created_at).tgl)
      + ' <span style="color:var(--slateLo)">' + esc(pecahWaktu(g.created_at).jam) + '</span></td>'
    + '<td class="mono" style="font-size:11px">' + esc(g.endpoint || "-") + '</td>'
    + '<td style="font-size:11.5px">' + esc(g.pesan)
      + '<div class="item-sub" style="font-family:Inter">' + esc(g.berkas) + ':' + g.baris
      + (g.kode_sql ? ' · SQLSTATE ' + esc(g.kode_sql) : '')
      + (g.oleh ? ' · ' + esc(g.oleh) : '') + '</div></td>'
    + '</tr>').join("");

  wadah.innerHTML =
    '<div class="warn-box">' + fmtNum(d.total) + ' galat server tercatat. '
    + 'Kode di bawah sama dengan yang disebut layar saat gagal, jadi laporan '
    + 'dari gudang bisa langsung dicocokkan.</div>'
    + '<div class="table-card"><table style="min-width:760px"><thead><tr>'
    + ['Kode','Waktu','Endpoint','Pesan'].map(h=>'<th>'+h+'</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table></div>';
}

const onLogCari = debounce(function(){
  logFilter.q = $("lgCari").value;
  logFilter.page = 1;
  refreshLog();
}, 300);

function onLogFilter(){
  logFilter.q       = $("lgCari").value;
  logFilter.aksi    = $("lgAksi").value;
  logFilter.entitas = $("lgModul").value;
  logFilter.user    = $("lgUser").value;
  logFilter.dari    = $("lgDari").value;
  logFilter.sampai  = $("lgSampai").value;
  logFilter.page    = 1;
  refreshLog();
}

function resetLog(){
  logFilter = { q:"", dari:"", sampai:"", aksi:"", entitas:"", user:"", page:1 };
  $("lgCari").value = ""; $("lgDari").value = ""; $("lgSampai").value = "";
  $("lgAksi").value = ""; $("lgModul").value = ""; $("lgUser").value = "";
  refreshLog();
}

function logGoPage(p){ logFilter.page = p; refreshLog(); }

async function refreshLog(){
  const wadah = $("lgHasil");
  if(!wadah) return;

  let d;
  try{
    d = await API.get("aktivitas/list.php", {
      q: logFilter.q, dari: logFilter.dari, sampai: logFilter.sampai,
      aksi: logFilter.aksi, entitas: logFilter.entitas,
      user: logFilter.user, page: logFilter.page
    });
  }catch(e){ tampilGalat(e); return; }

  logOpsi = d.opsi || logOpsi;
  const selAksi = $("lgAksi"), selModul = $("lgModul"), selUser = $("lgUser");
  if(selAksi)  selAksi.innerHTML  = opsiSelect(logOpsi.aksi, logFilter.aksi, "Semua aksi");
  if(selModul) selModul.innerHTML = opsiSelect(logOpsi.entitas, logFilter.entitas, "Semua modul");
  if(selUser){
    selUser.innerHTML = opsiSelect(
      logOpsi.user.map(u => ({ nilai:u.id, label:u.nama_lengkap || u.username })),
      logFilter.user, "Semua pengguna");
  }

  const unduh = $("lgUnduh");
  if(unduh){
    unduh.href = "api/export/pdf.php?jenis=aktivitas"
      + "&q=" + encodeURIComponent(logFilter.q)
      + "&aksi=" + encodeURIComponent(logFilter.aksi)
      + "&entitas=" + encodeURIComponent(logFilter.entitas)
      + "&user=" + encodeURIComponent(logFilter.user)
      + "&dari=" + encodeURIComponent(logFilter.dari)
      + "&sampai=" + encodeURIComponent(logFilter.sampai);
  }

  const ringkas = $("lgRingkas");
  if(ringkas){
    ringkas.innerHTML =
        statCard({ label:"Aktivitas tercatat", nilai:d.total, ikon:"unit", nada:"biru",
                   kaki:"sesuai penyaring" })
      + statCard({ label:"Hari ini", nilai:d.hari_ini, ikon:"tag", nada:"safe",
                   kaki:"kejadian sejak tengah malam" })
      + statCard({ label:"Pengguna aktif", nilai:d.orang_hari, ikon:"sku", nada:"amber",
                   kaki:"akun bergerak hari ini" });
    ringkas.querySelectorAll(".stat-value[data-nilai]").forEach(n =>
      Grafik.angkaNaik(n, Number(n.getAttribute("data-nilai"))));
  }

  const bisaHapusLog = bolehHapus("aktivitas");

  let baris = d.rows.map(r => {
    const w = pecahWaktu(r.created_at);
    const nada = r.nada === "bahaya" ? " bahaya" : (r.nada === "aman" ? " aman" : "");
    return '<tr>'
      + '<td style="white-space:nowrap"><div class="log-tgl">' + esc(w.tgl) + '</div>'
        + '<div class="log-jam">' + esc(w.jam) + '</div></td>'
      + '<td><div class="log-judul' + nada + '">' + esc(r.judul) + '</div>'
        + (r.rincian ? '<div class="item-sub">' + esc(r.rincian) + '</div>' : '') + '</td>'
      + '<td><span class="badge netral">' + esc(r.modul) + '</span></td>'
      + '<td style="font-size:11.5px; color:var(--slateLo)">' + esc(r.oleh || r.username || "-") + '</td>'
      + '<td class="mono" style="font-size:11px; color:var(--slateLo)">' + esc(r.ip || "-") + '</td>'
      + (bisaHapusLog
          ? '<td class="num">'
            + '<button class="icon-btn bahaya" onclick="hapusLogBaris(' + r.id + ')"'
            + ' aria-label="Hapus baris aktivitas ini">' + svgIcon("trash") + '</button></td>'
          : '')
      + '</tr>';
  }).join("");

  if(!d.rows.length){
    baris = '<tr class="empty-row"><td colspan="' + (bisaHapusLog ? 6 : 5) + '">'
      + 'Belum ada aktivitas pada penyaring ini.</td></tr>';
  }

  wadah.innerHTML =
    '<div class="info-box">Setiap penyimpanan, perubahan, penghapusan, impor PDF, unduhan '
    + 'laporan, dan percobaan masuk tercatat di sini lengkap dengan jamnya. Catatan log '
    + 'tidak bisa diubah'
    + (bisaHapusLog
        ? '. Yang dihapus hanya disingkirkan dari daftar, datanya masih tersimpan dan '
          + 'bisa dikembalikan lewat database bila ternyata keliru.'
        : ' atau dihapus dari aplikasi.')
    + '</div>'
    + '<div class="table-card"><table style="min-width:860px"><thead><tr>'
    + ["Waktu","Aktivitas","Modul","Oleh","IP"].concat(bisaHapusLog ? [""] : [])
        .map(h => '<th>' + esc(h) + '</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + paginationBar(d.total, d.page, d.total_pages, "logGoPage")
    + '</div>';
}

/**
 * Hapus satu baris log.
 *
 * Soft delete di server: barisnya hilang dari daftar dan dari ekspor PDF,
 * tapi masih ada di tabel. Kalimat konfirmasinya menyebut itu, supaya yang
 * menekannya tidak mengira jejaknya musnah — dan juga tidak mengira stok
 * ikut berubah, karena tidak ada perhitungan stok yang membaca tabel ini.
 */
async function hapusLogBaris(id){
  const ok = await konfirmasi(
    "Hapus baris aktivitas ini?",
    "Barisnya hilang dari daftar dan dari unduhan PDF. Stok tidak berubah "
      + "\u2014 log hanya catatan, bukan sumber angka stok.",
    "Hapus"
  );
  if(!ok) return;

  try{
    setSaveStatus("saving");
    await API.post("aktivitas/delete.php", { id: id });
    setSaveStatus("ok");
    toast("Baris aktivitas dihapus.");
    refreshLog();
  }catch(e){
    setSaveStatus("err");
    toast(e.message || "Gagal menghapus.", "err");
  }
}

/**
 * Hapus seluruh aktivitas pada rentang tanggal yang sedang dipilih.
 *
 * Dua langkah, dan langkah pertama dijalankan server: permintaan tanpa
 * `konfirmasi` hanya MENGHITUNG dan mengembalikan jumlahnya. Angkanya
 * dibacakan lebih dulu karena rentang yang keliru ketik bisa menyapu
 * berbulan-bulan jejak sekaligus, dan layar tidak boleh menebak jumlahnya
 * sendiri \u2014 yang berwenang menghitung adalah yang akan menghapus.
 */
async function hapusLogRentang(){
  const dari   = $("lgDari")   ? $("lgDari").value   : "";
  const sampai = $("lgSampai") ? $("lgSampai").value : "";
  if(!dari || !sampai){
    toast("Isi dulu rentang tanggal Dari dan s/d di atas.", "err");
    return;
  }

  let pratinjau;
  try{
    pratinjau = await API.post("aktivitas/delete.php", { dari: dari, sampai: sampai });
  }catch(e){
    toast(e.message || "Gagal memeriksa rentang.", "err");
    return;
  }

  const jml = Number(pratinjau.jumlah || 0);
  const ok = await konfirmasi(
    "Hapus " + fmtNum(jml) + " baris aktivitas?",
    "Seluruh aktivitas " + fmtDate(dari) + " s/d " + fmtDate(sampai)
      + " hilang dari daftar dan dari unduhan PDF. Stok tidak berubah. "
      + "Datanya masih tersimpan dan bisa dikembalikan lewat database.",
    "Hapus " + fmtNum(jml) + " baris"
  );
  if(!ok) return;

  try{
    setSaveStatus("saving");
    const r = await API.post("aktivitas/delete.php",
                             { dari: dari, sampai: sampai, konfirmasi: true });
    setSaveStatus("ok");
    toast(r.pesan || "Aktivitas dihapus.");
    refreshLog();
  }catch(e){
    setSaveStatus("err");
    toast(e.message || "Gagal menghapus.", "err");
  }
}

/* ================================================================== */
/* Master: Kategori                                                   */
/* ================================================================== */
let editKategoriId = null;
let kategoriRows = [];

function renderKategori(){
  const bolehUbah = sayaAdmin() && bolehTulis();

  let html = "";
  if(!bolehUbah){
    html += '<div class="info-box">Hanya admin yang bisa mengubah daftar kategori. '
      + 'Kamu masuk sebagai operator, jadi daftarnya hanya bisa dilihat.</div>';
  }

  if(bolehUbah){
    html += '<form class="form-card" id="katForm" onsubmit="submitKategori(event)">'
      + '<div class="form-grid">'
      + '<div><label class="field-label" for="kNama">Nama kategori</label>'
        + '<input type="text" id="kNama" maxlength="30" placeholder="Contoh: FISIO" required></div>'
      + '<div class="span2"><label class="field-label" for="kKet">Keterangan</label>'
        + '<input type="text" id="kKet" maxlength="120" placeholder="Untuk apa kategori ini"></div>'
      + '<div><label class="field-label" for="kUrutan">Urutan</label>'
        + '<input type="number" id="kUrutan" min="0" step="10" value="0"></div>'
      + '</div>'
      + '<div style="display:flex; gap:8px;">'
        + '<button type="submit" class="btn" id="kSubmit">' + svgIcon("plus") + 'Tambah kategori</button>'
        + '<button type="button" class="btn ghost" id="kBatal" style="display:none" onclick="batalEditKategori()">'
          + svgIcon("x") + 'Batal</button>'
      + '</div></form>';
  }

  html += '<div id="katHasil"></div>';
  wadahIsi().innerHTML = html;
  refreshKategori();
}

async function refreshKategori(){
  const wadah = $("katHasil");
  if(!wadah) return;

  let d;
  try{ d = await API.get("kategori/list.php"); }
  catch(e){ tampilGalat(e); return; }

  kategoriRows = d.rows;
  const bolehUbah = sayaAdmin() && bolehTulis();

  let baris = d.rows.map(k =>
    '<tr>'
    + '<td><div class="item-name">' + esc(k.nama) + '</div>'
      + (k.keterangan ? '<div class="item-sub" style="font-family:Inter">' + esc(k.keterangan) + '</div>' : '')
      + '</td>'
    + '<td class="num">' + fmtNum(k.dipakai) + '</td>'
    + '<td class="num mono" style="color:var(--slateLo)">' + k.urutan + '</td>'
    + '<td>' + (k.aktif
        ? '<span class="badge aman">' + svgIcon("check") + 'Aktif</span>'
        : '<span class="badge belum_diatur">Nonaktif</span>') + '</td>'
    + (bolehUbah
        ? '<td class="num" style="white-space:nowrap">'
          + '<button class="icon-btn" onclick="editKategori(' + k.id + ')" aria-label="Ubah ' + esc(k.nama) + '">' + svgIcon("edit") + '</button>'
          + '<button class="icon-btn bahaya" onclick="hapusKategori(' + k.id + ')" aria-label="Hapus ' + esc(k.nama) + '">' + svgIcon("trash") + '</button>'
          + '</td>'
        : '')
    + '</tr>'
  ).join("");

  if(!d.rows.length){
    baris = '<tr class="empty-row"><td colspan="' + (bolehUbah?5:4) + '">Belum ada kategori.</td></tr>';
  }

  const kolom = ["Kategori","Dipakai","Urutan","Status"].concat(bolehUbah?[""]:[]);

  wadah.innerHTML =
    (d.tanpa_kategori > 0
      ? '<div class="info-box"><b>' + fmtNum(d.tanpa_kategori) + '</b> barang belum punya kategori. '
        + 'Atur lewat menu Master → Barang.</div>'
      : '')
    + '<div class="table-card"><table style="min-width:560px"><thead><tr>'
    + kolom.map((h,i)=>'<th' + (i===1||i===2?' class="num"':'') + '>' + esc(h) + '</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + '<div class="pagination"><span>' + fmtNum(d.total) + ' kategori</span></div>'
    + '</div>';
}

function editKategori(id){
  const k = kategoriRows.find(x => x.id === id);
  if(!k) return;
  editKategoriId = id;
  $("kNama").value   = k.nama;
  $("kKet").value    = k.keterangan;
  $("kUrutan").value = k.urutan;
  $("kSubmit").innerHTML = svgIcon("edit") + "Simpan perubahan";
  $("kBatal").style.display = "inline-flex";
  $("katForm").scrollIntoView({ behavior:"smooth", block:"center" });
}

function batalEditKategori(){ resetFormKategori(); }

function resetFormKategori(){
  editKategoriId = null;
  if($("kNama"))   $("kNama").value = "";
  if($("kKet"))    $("kKet").value = "";
  if($("kUrutan")) $("kUrutan").value = "0";
  if($("kSubmit")) $("kSubmit").innerHTML = svgIcon("plus") + "Tambah kategori";
  if($("kBatal"))  $("kBatal").style.display = "none";
}

async function submitKategori(e){
  e.preventDefault();
  const body = {
    id:         editKategoriId || 0,
    nama:       $("kNama").value.trim(),
    keterangan: $("kKet").value.trim(),
    urutan:     Number($("kUrutan").value) || 0,
    aktif:      true
  };
  if(!body.nama){ toast("Nama kategori wajib diisi.", "err"); return; }

  const tbl = $("kSubmit");
  if(tbl) tbl.disabled = true;
  setSaveStatus("saving");
  try{
    const res = await API.post("kategori/save.php", body);
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    resetFormKategori();
    refreshKategori();
    segarkanDaftarKategori();
  }catch(err){ tampilGalat(err); }
  finally{ if(tbl) tbl.disabled = false; }
}

async function hapusKategori(id){
  const k = kategoriRows.find(x => x.id === id);
  if(!k) return;

  // Kategori yang masih dipakai butuh tujuan pemindahan lebih dulu.
  if(k.dipakai > 0){
    const tujuan = await pilihTujuanKategori(k);
    if(tujuan === null) return;
    await kirimHapusKategori(id, tujuan);
    return;
  }

  const ok = await konfirmasi(
    'Hapus kategori "' + k.nama + '"?',
    "Kategori ini belum dipakai barang mana pun, jadi aman dihapus.",
    "Hapus kategori"
  );
  if(!ok) return;
  await kirimHapusKategori(id, "");
}

/** Dialog pemilihan kategori tujuan sebelum menghapus yang masih dipakai. */
function pilihTujuanKategori(k){
  return new Promise(resolve => {
    const lain = kategoriRows.filter(x => x.id !== k.id && x.aktif);
    const m = modalKonten(false);
    m.isi(
      '<h3>Pindahkan barangnya dulu</h3>'
      + '<p>Kategori <b>' + esc(k.nama) + '</b> masih dipakai <b>' + fmtNum(k.dipakai)
      + '</b> barang. Pilih kategori tujuan sebelum menghapusnya.</p>'
      + '<label class="field-label" for="katTujuan">Pindahkan ke</label>'
      + '<select id="katTujuan" style="width:100%; margin-bottom:18px;">'
        + '<option value="">— Tanpa kategori —</option>'
        + lain.map(x => '<option value="' + esc(x.nama) + '">' + esc(x.nama) + '</option>').join("")
      + '</select>'
      + '<div class="modal-act">'
        + '<button type="button" class="btn ghost" data-act="tutup">Batal</button>'
        + '<button type="button" class="btn danger-btn" data-act="lanjut">Pindahkan &amp; hapus</button>'
      + '</div>'
    );
    m.el.addEventListener("click", ev => {
      if(ev.target.closest('[data-act="lanjut"]')){
        const v = m.el.querySelector("#katTujuan").value;
        m.tutup();
        resolve(v);
      } else if(ev.target.closest('[data-act="tutup"]')){
        resolve(null);
      }
    });
  });
}

async function kirimHapusKategori(id, pindahKe){
  setSaveStatus("saving");
  try{
    const res = await API.post("kategori/delete.php", { id:id, pindah_ke:pindahKe });
    setSaveStatus("ok");
    toast(res.pesan || "Dihapus.");
    refreshKategori();
    segarkanDaftarKategori();
  }catch(e){ tampilGalat(e); }
}

/** Ambil ulang daftar kategori supaya dropdown di halaman lain ikut segar. */
async function segarkanDaftarKategori(){
  try{
    const d = await API.masterList({ page:1 });
    if(d.kategori_options) window.KATEGORI_OPTIONS = d.kategori_options;
  }catch(e){ /* bukan galat fatal */ }
}

/* ================================================================== */
/* Master: Keterangan barang masuk / keluar                           */
/* ================================================================== */
/* Satu halaman melayani dua menu; yang membedakan hanya arahnya.      */
let ketJenis = "masuk";
let editKetId = null;
let ketRows = [];

// Nama arah dan contoh isian, satu tempat saja. Dipakai judul, penjelasan,
// dan placeholder, supaya menambah arah baru tidak menuntut penyuntingan di
// beberapa tempat sekaligus.
const KET_ARAH = {
  masuk:  { menu:"Barang masuk",  kata:"barang masuk",  contoh:"Contoh: Retur Supplier" },
  keluar: { menu:"Barang keluar", kata:"barang keluar", contoh:"Contoh: Kirim Cabang" },
  retur:  { menu:"Retur",         kata:"retur",         contoh:"Contoh: Menunggu Kurir" }
};

function renderKeterangan(jenis){
  ketJenis = KET_ARAH[jenis] ? jenis : "masuk";
  editKetId = null;

  const bolehUbah = sayaAdmin() && bolehTulis();
  const arah = KET_ARAH[ketJenis].kata;

  let html = "";
  if(!bolehUbah){
    html += '<div class="info-box">Hanya admin yang bisa mengubah daftar ini. '
      + 'Isinya tetap bisa dilihat.</div>';
  }

  if(bolehUbah){
    html += '<form class="form-card" id="ketForm" onsubmit="submitKeterangan(event)">'
      + '<div class="form-grid">'
      + '<div><label class="field-label" for="ketNama">Nama keterangan</label>'
        + '<input type="text" id="ketNama" maxlength="50" placeholder="'
        + KET_ARAH[ketJenis].contoh
        + '" required></div>'
      + '<div class="span2"><label class="field-label" for="ketCatatan">Catatan</label>'
        + '<input type="text" id="ketCatatan" maxlength="120" placeholder="Kapan pilihan ini dipakai"></div>'
      + '<div><label class="field-label" for="ketUrutan">Urutan tampil</label>'
        + '<input type="number" id="ketUrutan" min="0" step="10" value="0">'
        + '<div class="field-hint">Angka kecil muncul lebih dulu di dropdown. '
          + 'Biarkan saja bila tidak penting.</div></div>'
      + '<div><label class="field-label" for="ketAktif">Status</label>'
        + '<select id="ketAktif"><option value="1">Aktif</option><option value="0">Nonaktif</option></select></div>'
      + (ketJenis === "retur"
          ? '<div class="span2"><label class="field-label" for="ketTambahStok">Pengaruh ke stok</label>'
            + '<select id="ketTambahStok">'
              + '<option value="1">Mengembalikan barang ke stok</option>'
              + '<option value="0">Tidak menambah stok</option>'
            + '</select>'
            + '<div class="field-hint">Retur dengan keterangan ini akan menambah stok lewat '
              + 'Barang masuk "Retur Masuk". Mengubahnya ikut menyusulkan retur yang sudah '
              + 'tercatat dengan keterangan ini.</div></div>'
          : '')
      + '</div>'
      + '<div style="display:flex; gap:8px;">'
        + '<button type="submit" class="btn" id="ketSubmit">' + svgIcon("plus") + 'Tambah keterangan</button>'
        + '<button type="button" class="btn ghost" id="ketBatal" style="display:none" onclick="batalEditKeterangan()">'
          + svgIcon("x") + 'Batal</button>'
      + '</div></form>';
  }

  html += '<div id="ketHasil"></div>';
  wadahIsi().innerHTML = html;
  refreshKeterangan();
}

async function refreshKeterangan(){
  const wadah = $("ketHasil");
  if(!wadah) return;

  let d;
  try{ d = await API.get("keterangan/list.php", { jenis: ketJenis }); }
  catch(e){ tampilGalat(e); return; }

  ketRows = d.rows;
  const bolehUbah = sayaAdmin() && bolehTulis();
  const arah = KET_ARAH[ketJenis].menu;

  let baris = d.rows.map((k, i) => {
    // Baris terkunci dipakai sistem; tombolnya dimatikan sekalian, bukan
    // hanya ditolak server, supaya alasannya terbaca.
    const kunci = k.terkunci === 1;
    return '<tr>'
      + '<td><div class="item-name">' + esc(k.nama)
        + (kunci ? '<span class="flag-gen">DIPAKAI SISTEM</span>' : '')
        + (k.tambah_stok === 1 ? '<span class="badge aman" style="margin-left:6px">'
            + svgIcon("check") + 'Menambah stok</span>' : '') + '</div>'
        + (k.catatan ? '<div class="item-sub" style="font-family:Inter">' + esc(k.catatan) + '</div>' : '')
        + '</td>'
      + '<td class="num">' + fmtNum(k.dipakai) + '</td>'
      + '<td class="num" style="white-space:nowrap">'
        + (bolehUbah
            ? '<button class="icon-btn" onclick="geserKeterangan(' + k.id + ',-1)" aria-label="Naikkan ' + esc(k.nama) + '"'
              + (i === 0 ? ' disabled' : '') + '>' + svgIcon("naik") + '</button>'
              + '<button class="icon-btn" onclick="geserKeterangan(' + k.id + ',1)" aria-label="Turunkan ' + esc(k.nama) + '"'
              + (i === d.rows.length - 1 ? ' disabled' : '') + '>' + svgIcon("turun") + '</button>'
            : '<span class="mono" style="color:var(--slateLo)">' + (i + 1) + '</span>')
        + '</td>'
      + '<td>' + (k.aktif
          ? '<span class="badge aman">' + svgIcon("check") + 'Aktif</span>'
          : '<span class="badge belum_diatur">Nonaktif</span>') + '</td>'
      + (bolehUbah
          ? '<td class="num" style="white-space:nowrap">'
            + '<button class="icon-btn" onclick="editKeterangan(' + k.id + ')" aria-label="Ubah ' + esc(k.nama) + '">'
              + svgIcon("edit") + '</button>'
            + '<button class="icon-btn bahaya" onclick="hapusKeterangan(' + k.id + ')"'
              + (kunci ? ' disabled title="Dipakai sistem, tidak bisa dihapus"' : '')
              + ' aria-label="Hapus ' + esc(k.nama) + '">' + svgIcon("trash") + '</button>'
            + '</td>'
          : '')
      + '</tr>';
  }).join("");

  if(!d.rows.length){
    baris = '<tr class="empty-row"><td colspan="' + (bolehUbah?5:4) + '">Belum ada pilihan keterangan.</td></tr>';
  }

  const kolom = ["Keterangan","Dipakai","Urutan tampil","Status"].concat(bolehUbah?[""]:[]);

  wadah.innerHTML =
    '<div class="info-box">Daftar ini mengisi dropdown <b>Keterangan</b> di menu <b>' + esc(arah) + '</b>. '
    + 'Mengganti nama pilihan ikut memperbarui catatan yang sudah memakainya, '
    + 'jadi riwayat lama tidak kehilangan artinya.'
    + (ketJenis === "retur"
        ? ' Keterangan bertanda <b>Menambah stok</b> membuat returnya langsung masuk ke '
          + 'Barang masuk "Retur Masuk". Yang tidak bertanda hanya dicatat dan belum '
          + 'menyentuh stok. Ubah lewat tombol pensil, di kolom <b>Pengaruh ke stok</b>.'
        : '')
    + '</div>'
    + (d.tanpa_keterangan > 0
        ? '<div class="warn-box">' + fmtNum(d.tanpa_keterangan) + ' catatan ' + esc(arah.toLowerCase())
          + ' keterangannya masih kosong.</div>'
        : '')
    + '<div class="table-card"><table style="min-width:640px"><thead><tr>'
    + kolom.map((h,i)=>'<th'+(i>=1&&i<=2?' class="num"':'')+'>'+esc(h)+'</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + '<div class="pagination"><span>' + fmtNum(d.total) + ' pilihan</span></div>'
    + '</div>';
}

/**
 * Pindahkan satu pilihan naik atau turun satu langkah.
 *
 * Angka "urutan" hanya alat untuk mengurutkan dropdown, dan angka telanjang
 * di layar tidak menerangkan apa pun — yang ingin dilakukan orang adalah
 * "yang ini di atas". Jadi yang ditampilkan tombol, dan angkanya ditukar
 * dengan tetangganya di belakang layar.
 */
async function geserKeterangan(id, arah){
  const i = ketRows.findIndex(x => x.id === id);
  const j = i + arah;
  if(i < 0 || j < 0 || j >= ketRows.length) return;

  const a = ketRows[i], b = ketRows[j];
  // Urutan yang kembar membuat pertukaran tidak kelihatan; beri jarak dulu.
  const urutA = a.urutan === b.urutan ? (i + 1) * 10 : b.urutan;
  const urutB = a.urutan === b.urutan ? (j + 1) * 10 : a.urutan;

  setSaveStatus("saving");
  try{
    for(const [k, urut] of [[a, urutA], [b, urutB]]){
      await API.post("keterangan/save.php", {
        id: k.id, jenis: ketJenis, nama: k.nama, catatan: k.catatan || "",
        urutan: urut, aktif: !!k.aktif
      });
    }
    setSaveStatus("ok");
    refreshKeterangan();
    segarkanDaftarKeterangan();
  }catch(e){ tampilGalat(e); }
}

function editKeterangan(id){
  const k = ketRows.find(x => x.id === id);
  if(!k) return;
  editKetId = id;
  $("ketNama").value    = k.nama;
  $("ketCatatan").value = k.catatan || "";
  $("ketUrutan").value  = k.urutan;
  $("ketAktif").value   = String(k.aktif);
  if($("ketTambahStok")) $("ketTambahStok").value = String(k.tambah_stok || 0);
  $("ketSubmit").innerHTML = svgIcon("check") + "Simpan perubahan";
  $("ketBatal").style.display = "inline-flex";
  $("ketForm").scrollIntoView({ behavior:"smooth", block:"start" });
}

function batalEditKeterangan(){
  editKetId = null;
  if($("ketForm")) $("ketForm").reset();
  if($("ketUrutan")) $("ketUrutan").value = 0;
  if($("ketAktif")) $("ketAktif").value = "1";
  if($("ketTambahStok")) $("ketTambahStok").value = "1";   // bawaan: menambah stok
  if($("ketSubmit")) $("ketSubmit").innerHTML = svgIcon("plus") + "Tambah keterangan";
  if($("ketBatal")) $("ketBatal").style.display = "none";
}

async function submitKeterangan(e){
  e.preventDefault();
  const body = {
    id:      editKetId || 0,
    jenis:   ketJenis,
    nama:    $("ketNama").value.trim(),
    catatan: $("ketCatatan").value.trim(),
    urutan:  Number($("ketUrutan").value) || 0,
    aktif:   $("ketAktif").value === "1"
  };
  if(ketJenis === "retur" && $("ketTambahStok")){
    body.tambah_stok = $("ketTambahStok").value === "1";
  }
  if(!body.nama){ toast("Nama keterangan wajib diisi.", "err"); return; }

  const tbl = $("ketSubmit");
  if(tbl) tbl.disabled = true;
  setSaveStatus("saving");
  try{
    const res = await API.post("keterangan/save.php", body);
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    batalEditKeterangan();
    refreshKeterangan();
    segarkanDaftarKeterangan();
  }catch(err){ tampilGalat(err); }
  finally{ if(tbl) tbl.disabled = false; }
}

async function hapusKeterangan(id){
  const k = ketRows.find(x => x.id === id);
  if(!k) return;

  if(k.dipakai > 0){
    const tujuan = await pilihTujuanKeterangan(k);
    if(tujuan === null) return;
    await kirimHapusKeterangan(id, tujuan);
    return;
  }
  const ok = await konfirmasi(
    'Hapus keterangan "' + k.nama + '"?',
    "Pilihan ini akan hilang dari dropdown. Catatan lama tidak terpengaruh karena belum ada yang memakainya.",
    "Hapus"
  );
  if(!ok) return;
  await kirimHapusKeterangan(id, "");
}

/** Dialog pemilihan tujuan sebelum menghapus pilihan yang masih dipakai. */
function pilihTujuanKeterangan(k){
  return new Promise(resolve => {
    const lain = ketRows.filter(x => x.id !== k.id && x.aktif);
    if(!lain.length){
      toast("Tidak ada keterangan lain sebagai tujuan pemindahan.", "err");
      resolve(null);
      return;
    }
    const m = modalKonten(false);
    m.isi(
      '<h3>Pindahkan catatannya dulu</h3>'
      + '<p>Keterangan <b>' + esc(k.nama) + '</b> masih dipakai <b>' + fmtNum(k.dipakai)
      + '</b> catatan. Pilih tujuan sebelum menghapusnya.</p>'
      + '<label class="field-label" for="ketTujuan">Pindahkan ke</label>'
      + '<select id="ketTujuan" style="width:100%; margin-bottom:18px;">'
        + lain.map(x => '<option value="' + esc(x.nama) + '">' + esc(x.nama) + '</option>').join("")
      + '</select>'
      + '<div class="modal-act">'
        + '<button type="button" class="btn ghost" data-act="tutup">Batal</button>'
        + '<button type="button" class="btn danger-btn" data-act="lanjut">Pindahkan &amp; hapus</button>'
      + '</div>'
    );
    m.el.addEventListener("click", ev => {
      if(ev.target.closest('[data-act="lanjut"]')){
        const v = m.el.querySelector("#ketTujuan").value;
        m.tutup();
        resolve(v);
      } else if(ev.target.closest('[data-act="tutup"]')){
        resolve(null);
      }
    });
  });
}

async function kirimHapusKeterangan(id, pindahKe){
  setSaveStatus("saving");
  try{
    const res = await API.post("keterangan/delete.php", { id:id, jenis:ketJenis, pindah_ke:pindahKe });
    setSaveStatus("ok");
    toast(res.pesan || "Dihapus.");
    refreshKeterangan();
    segarkanDaftarKeterangan();
  }catch(e){ tampilGalat(e); }
}

/**
 * Segarkan daftar pilihan yang dipegang halaman lain.
 *
 * Form Barang masuk/keluar membangun dropdown-nya dari window.KET_*, yang
 * diisi saat halaman dimuat. Tanpa ini, pilihan yang baru ditambah tidak
 * muncul sampai halaman dimuat ulang.
 */
async function segarkanDaftarKeterangan(){
  try{
    const [m, k, r] = await Promise.all([
      API.get("keterangan/list.php", { jenis:"masuk" }),
      API.get("keterangan/list.php", { jenis:"keluar" }),
      API.get("keterangan/list.php", { jenis:"retur" })
    ]);
    window.KET_MASUK  = m.rows.filter(x => x.aktif).map(x => x.nama);
    window.KET_KELUAR = k.rows.filter(x => x.aktif).map(x => x.nama);
    // Menu Retur membangun dropdownnya dari daftar ini juga.
    returStatusOptions = r.rows.filter(x => x.aktif).map(x => x.nama);
  }catch(e){ /* bukan galat fatal */ }
}

/* ================================================================== */
/* Master: Stok minimal                                               */
/* ================================================================== */

let minFilter = { q:"", kategori:"Semua", status:"", hanya:"semua", page:1 };
let minRows   = [];

/**
 * Setel ambang "perlu order" tiap barang.
 *
 * Sebelumnya ambang ini hanya bisa diubah lewat form Master barang — satu
 * barang per satu kali buka, dan khusus admin, karena form itu mengubah
 * seluruh data barangnya. Padahal yang paling tahu angkanya orang gudang, dan
 * lebih dari seribu barang masih berambang 0 sehingga statusnya tidak pernah
 * bisa dinilai.
 *
 * Layar ini hanya menyentuh satu kolom dan tidak menggeser stok sama sekali,
 * jadi boleh dipakai operator; tiap perubahan tercatat di Log aktivitas
 * berikut nilai lamanya.
 */
function renderMinimal(){
  const bisaUbah = bolehTulis();

  let html = "";
  if(!bisaUbah){
    html += '<div class="info-box">Akun ini hanya bisa melihat ambang stok minimal.</div>';
  }

  html += '<div class="toolbar">'
    + '<div class="search-wrap">' + svgIcon("search")
      + '<input type="text" id="mnCari" placeholder="Cari nama, SKU, atau barcode&hellip;" oninput="onMinCari()"></div>'
    + '<select id="mnKategori" onchange="onMinFilter()"><option value="Semua">Semua kategori</option></select>'
    + '<select id="mnStatus" onchange="onMinFilter()">'
      + '<option value="">Semua status</option>'
      + '<option value="kritis">Perlu order</option>'
      + '<option value="rendah">Menipis</option>'
      + '<option value="aman">Aman</option>'
      + '<option value="belum_diatur">Belum diatur</option>'
      + '</select>'
    + '<select id="mnHanya" onchange="onMinFilter()">'
      + '<option value="semua">Semua barang</option>'
      + '<option value="belum">Ambangnya masih 0</option>'
      + '<option value="sudah">Ambangnya sudah diisi</option>'
      + '</select>'
    + '<button type="button" class="btn ghost" onclick="resetMinimal()">' + svgIcon("x") + 'Reset</button>'
    + (bisaUbah
        ? '<button type="button" class="btn ghost" onclick="setelMinimalMassal()" '
          + 'title="Setel satu angka untuk SELURUH barang yang lolos penyaring ini">'
          + svgIcon("edit") + 'Setel massal</button>'
        : '')
    + '</div>'
    + '<div class="stat-row" id="mnRingkas"></div>'
    + '<div id="mnHasil"></div>';

  wadahIsi().innerHTML = html;
  $("mnCari").value   = minFilter.q;
  $("mnStatus").value = minFilter.status;
  $("mnHanya").value  = minFilter.hanya;
  refreshMinimal();
}

const onMinCari = debounce(function(){
  minFilter.q = $("mnCari").value;
  minFilter.page = 1;
  refreshMinimal();
}, 300);

function onMinFilter(){
  minFilter.q        = $("mnCari").value;
  minFilter.kategori = $("mnKategori").value;
  minFilter.status   = $("mnStatus").value;
  minFilter.hanya    = $("mnHanya").value;
  minFilter.page     = 1;
  refreshMinimal();
}

function resetMinimal(){
  minFilter = { q:"", kategori:"Semua", status:"", hanya:"semua", page:1 };
  if($("mnCari")) $("mnCari").value = "";
  if($("mnKategori")) $("mnKategori").value = "Semua";
  if($("mnStatus")) $("mnStatus").value = "";
  if($("mnHanya")) $("mnHanya").value = "semua";
  refreshMinimal();
}

function minGoPage(p){ minFilter.page = p; refreshMinimal(); }

async function refreshMinimal(){
  const wadah = $("mnHasil");
  if(!wadah) return;

  let d;
  try{
    d = await API.get("minimal/list.php", {
      q: minFilter.q, kategori: minFilter.kategori,
      status: minFilter.status, hanya: minFilter.hanya, page: minFilter.page
    });
  }catch(e){
    tampilGalat(e);
    wadah.innerHTML = '<div class="warn-box"><b>Data tidak bisa dimuat.</b><br>'
      + esc(rapikanPesanGalat(e)) + rincianGalat(e) + '</div>';
    return;
  }

  minRows = d.rows;
  const bisaUbah = bolehTulis();

  // Dropdown kategori diisi dari server; dibandingkan dengan isi elemennya
  // sendiri, karena pindah tab menggambar ulang toolbar dari nol.
  const selKat = $("mnKategori");
  if(selKat && Array.isArray(d.kategori)){
    const isi = '<option value="Semua">Semua kategori</option>'
      + d.kategori.map(k => '<option value="' + esc(k) + '">' + esc(k) + '</option>').join("");
    if(selKat.innerHTML !== isi){
      selKat.innerHTML = isi;
      selKat.value = minFilter.kategori || "Semua";
    }
  }

  const ringkas = $("mnRingkas");
  if(ringkas){
    ringkas.innerHTML =
        statCard({ label:"Barang", nilai:d.total, ikon:"sku", nada:"biru",
                   kaki:"pada penyaring ini" })
      + statCard({ label:"Ambang masih 0", nilai:d.belum_diatur, ikon:"kosong", nada:"",
                   tone:"muted", kaki:"statusnya belum bisa dinilai" });
    ringkas.querySelectorAll(".stat-value[data-nilai]").forEach(n =>
      Grafik.angkaNaik(n, Number(n.getAttribute("data-nilai"))));
  }

  const labelStatus = { kritis:"Perlu order", rendah:"Menipis", aman:"Aman", belum_diatur:"Belum diatur" };

  let baris = d.rows.map(r =>
    '<tr>'
    + '<td class="mono" style="font-size:11px; color:var(--slateLo)">' + esc(r.sku || "-") + '</td>'
    + '<td><div class="item-name">' + esc(r.nama) + '</div>'
      + '<div class="item-sub">' + esc(r.barcode || "-") + '</div></td>'
    + '<td style="color:var(--slate)">' + esc(r.kategori || "-") + '</td>'
    + '<td class="num" style="font-weight:700">' + fmtNum(r.stok_akhir) + '</td>'
    + '<td class="num" style="color:var(--slateLo)">' + fmtNum(r.keluar_per_bulan) + '</td>'
    + '<td class="num">'
      + (bisaUbah
          ? '<input type="number" min="0" style="width:90px; text-align:right" value="' + r.stok_minimal + '"'
            + ' onchange="simpanMinimal(' + r.id + ', this)"'
            + ' aria-label="Stok minimal ' + esc(r.nama) + '">'
          : fmtNum(r.stok_minimal))
      + '</td>'
    + '<td><span class="badge ' + esc(r.status) + '">' + esc(labelStatus[r.status] || r.status) + '</span></td>'
    + '</tr>').join("");

  if(!d.rows.length){
    baris = '<tr class="empty-row"><td colspan="7">Tidak ada barang pada penyaring ini.</td></tr>';
  }

  wadah.innerHTML =
    '<div class="info-box">Ambang ini yang menentukan kapan sebuah barang disebut '
    + '<b>Perlu order</b>. Selama ambangnya masih 0, statusnya tidak pernah bisa dinilai. '
    + 'Angkanya tersimpan begitu kamu pindah dari kolomnya. Kolom <b>keluar/bln</b> adalah '
    + 'rata-rata barang keluar 90 hari terakhir dibagi tiga — pembantu memutuskan, bukan '
    + 'angka yang dipaksakan.</div>'
    + '<div class="table-card"><table style="min-width:860px"><thead><tr>'
    + ["SKU","Barang","Kategori","Stok akhir","Keluar/bln","Stok minimal","Status"]
        .map((h,i)=>'<th'+(i>=3&&i<=5?' class="num"':'')+'>'+esc(h)+'</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + paginationBar(d.total, d.page, d.total_pages, "minGoPage")
    + '</div>';
}

/** Simpan ambang satu barang; dipanggil saat kolomnya ditinggalkan. */
async function simpanMinimal(id, el){
  const nilai = Number(el.value);
  const semula = minRows.find(x => x.id === id);

  if(!Number.isFinite(nilai) || nilai < 0){
    toast("Stok minimal tidak boleh negatif.", "err");
    if(semula) el.value = semula.stok_minimal;
    return;
  }
  if(semula && Number(semula.stok_minimal) === nilai) return;   // tidak berubah

  setSaveStatus("saving");
  try{
    const res = await API.post("minimal/save.php", { id: id, stok_minimal: nilai });
    setSaveStatus("ok");
    if(semula) semula.stok_minimal = nilai;
    if(res.diubah > 0) toast(res.pesan);
    // Statusnya ikut berubah begitu ambangnya berubah, jadi tabelnya digambar
    // ulang — bukan dibiarkan menampilkan status yang sudah tidak berlaku.
    refreshMinimal();
  }catch(e){
    tampilGalat(e);
    if(semula) el.value = semula.stok_minimal;
  }
}

/** Setel satu angka untuk SELURUH barang yang lolos penyaring. */
async function setelMinimalMassal(){
  const isi = window.prompt(
    "Setel stok minimal untuk SELURUH barang yang lolos penyaring ini "
      + "(bukan hanya yang terlihat di halaman ini).\n\n"
      + "Stok tidak berubah; yang berubah hanya ambang kapan barang disebut perlu order.\n\n"
      + "Isi angkanya:", "0");
  if(isi === null) return;

  const nilai = Number(String(isi).trim());
  if(!Number.isFinite(nilai) || nilai < 0){
    toast("Isi angka yang sah, minimal 0.", "err");
    return;
  }

  const ok = await konfirmasi(
    "Setel stok minimal ke " + fmtNum(nilai) + "?",
    "Dipasang ke seluruh barang yang lolos penyaring saat ini. "
      + "Bisa diubah lagi kapan saja, dan tiap perubahan tercatat di Log aktivitas.",
    "Ya, setel"
  );
  if(!ok) return;

  setSaveStatus("saving");
  try{
    const res = await API.post("minimal/save.php", {
      stok_minimal: nilai,
      semua_tersaring: {
        q: minFilter.q, kategori: minFilter.kategori,
        status: minFilter.status, hanya: minFilter.hanya
      }
    });
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    refreshMinimal();
  }catch(e){ tampilGalat(e); }
}

/* ================================================================== */
/* Master: Pengguna                                                   */
/* ================================================================== */
let editPenggunaId = null;
let penggunaRows = [];
// Daftar menu dan peran datang dari server, supaya layar tidak pernah
// menawarkan sesuatu yang tidak dikenal includes/izin.php.
let menuOptions = {};
let menuGrupMenu = {};
let menuBawaan  = [];
let peranOptions = { operator:"Operator", admin:"Admin" };
// Gudang yang ada, untuk menggambar kotak hak gudang. Datang dari server
// supaya layar tidak pernah menawarkan gudang yang tidak dikenal
// includes/gudang.php.
let gudangOpsi = [];

function renderPengguna(){
  if(!sayaAdmin()){
    wadahIsi().innerHTML = '<div class="info-box">Halaman ini hanya untuk admin.</div>';
    return;
  }

  let html = '<form class="form-card" id="pForm" onsubmit="submitPengguna(event)">'
    + '<div class="form-grid">'
    + '<div><label class="field-label" for="pUser">Username</label>'
      + '<input type="text" id="pUser" maxlength="50" autocomplete="off" placeholder="huruf kecil, tanpa spasi" required></div>'
    + '<div class="span2"><label class="field-label" for="pNama">Nama lengkap</label>'
      + '<input type="text" id="pNama" maxlength="100" placeholder="Nama yang tampil di riwayat" required></div>'
    + '<div><label class="field-label" for="pRole">Peran</label>'
      + '<select id="pRole" onchange="onPeranBerubah()"></select></div>'
    + '<div><label class="field-label" for="pAktif">Status</label>'
      + '<select id="pAktif"><option value="1">Aktif</option><option value="0">Nonaktif</option></select></div>'
    + '<div class="span2"><label class="field-label" for="pSandi">Password</label>'
      + '<input type="password" id="pSandi" autocomplete="new-password" placeholder="Minimal 8 karakter">'
      + '<div id="pSandiCatatan" style="font-size:11px; color:var(--slateLo); margin-top:5px; display:none;">'
        + 'Kosongkan bila tidak ingin mengganti password.</div></div>'
    + '</div>'
    + '<div id="pAksesKotak" class="akses-kotak">'
      + '<div class="akses-kepala">'
        + '<span class="field-label" style="margin:0">Menu yang boleh dibuka</span>'
        + '<span class="akses-aksi">'
          + '<button type="button" class="btn ghost kecil" onclick="pilihSemuaAkses(true)">Pilih semua</button>'
          + '<button type="button" class="btn ghost kecil" onclick="pilihSemuaAkses(false)">Kosongkan</button>'
        + '</span>'
      + '</div>'
      + '<div class="akses-daftar" id="pAksesDaftar"></div>'
      + '<div class="akses-kaki" id="pAksesKaki"></div>'
    + '</div>'
    /* Kotak kedua, sengaja terpisah dari yang pertama: melihat dan menghapus
     * adalah dua keputusan berbeda, dan sebagian besar akun yang boleh
     * membuka sebuah menu tidak boleh menghapus isinya. Digabung jadi satu
     * baris bercentang dua, keduanya mudah tercentang sekaligus tanpa
     * disadari. */
    + '<div id="pHapusKotak" class="akses-kotak">'
      + '<div class="akses-kepala">'
        + '<span class="field-label" style="margin:0">Boleh menghapus isinya</span>'
        + '<span class="akses-aksi">'
          + '<button type="button" class="btn ghost kecil" onclick="pilihSemuaHapus(true)">Pilih semua</button>'
          + '<button type="button" class="btn ghost kecil" onclick="pilihSemuaHapus(false)">Kosongkan</button>'
        + '</span>'
      + '</div>'
      + '<div class="akses-daftar" id="pHapusDaftar"></div>'
      + '<div class="akses-kaki" id="pHapusKaki"></div>'
    + '</div>'
    /* Kotak ketiga: gudang. Sengaja terpisah lagi, dan bukan baris di dalam
     * kotak menu, karena pertanyaannya memang berbeda — "boleh membuka menu
     * Barang keluar" dan "boleh melihat barang keluar gudang Solo" tidak
     * saling menyiratkan. Digabung, keduanya mudah tercentang sekaligus
     * tanpa disadari, dan yang tercentang tanpa disadari di sini adalah
     * seluruh isi sebuah gudang. */
    + (gudangOpsi.length > 1
        ? '<div id="pGudangKotak" class="akses-kotak">'
          + '<div class="akses-kepala">'
            + '<span class="field-label" style="margin:0">Gudang yang boleh dibuka</span>'
          + '</div>'
          + '<div class="akses-daftar" id="pGudangDaftar"></div>'
          + '<div class="akses-kaki" id="pGudangKaki"></div>'
        + '</div>'
        : '')
    + '<div style="display:flex; gap:8px;">'
      + '<button type="submit" class="btn" id="pSubmit">' + svgIcon("plus") + 'Tambah akun</button>'
      + '<button type="button" class="btn ghost" id="pBatal" style="display:none" onclick="batalEditPengguna()">'
        + svgIcon("x") + 'Batal</button>'
    + '</div></form>'
    + '<div id="pHasil"></div>';

  wadahIsi().innerHTML = html;
  refreshPengguna();
}

async function refreshPengguna(){
  const wadah = $("pHasil");
  if(!wadah) return;

  let d;
  try{ d = await API.get("pengguna/list.php"); }
  catch(e){ tampilGalat(e); return; }

  penggunaRows = d.rows;
  if(d.menu_options)  menuOptions  = d.menu_options;
  if(d.menu_grup)     menuGrupMenu = d.menu_grup;
  if(d.menu_bawaan)   menuBawaan   = d.menu_bawaan;
  if(d.peran_options) peranOptions = d.peran_options;
  if(d.gudang_opsi)   gudangOpsi   = d.gudang_opsi;
  isiPilihanPengguna();

  const baris = d.rows.map(u => {
    // Admin aktif terakhir tidak boleh dihapus — tombolnya dimatikan
    // sekalian, bukan hanya ditolak server, supaya niatnya terbaca.
    const kunciHapus = u.ini_saya || (u.role === "admin" && u.aktif && d.admin_aktif <= 1);
    const alasan = u.ini_saya ? "Tidak bisa menghapus akun sendiri"
                 : (kunciHapus ? "Satu-satunya admin aktif" : "Hapus akun");
    return '<tr>'
      + '<td><div class="item-name">' + esc(u.nama_lengkap)
        + (u.ini_saya ? '<span class="flag-gen">AKUN ANDA</span>' : '') + '</div>'
        + '<div class="item-sub">' + esc(u.username) + '</div></td>'
      + '<td>' + lencanaPeran(u.role) + '</td>'
      + '<td>' + ringkasAkses(u) + '</td>'
      /* Gudang disebut di kolomnya sendiri, bukan diselipkan ke ringkasan
       * akses. Keduanya pembatas yang berbeda, dan yang membaca tabel ini
       * biasanya sedang memeriksa salah satunya, bukan dua-duanya. */
      + '<td style="font-size:11.5px">' + esc(u.gudang_label || '-')
        + (u.role !== "admin" && (u.gudang || []).length === 0
            ? '<div class="item-sub" style="font-family:Inter">bawaan</div>'
            : '')
        + '</td>'
      + '<td>' + (u.aktif
          ? '<span class="badge aman">' + svgIcon("check") + 'Aktif</span>'
          : '<span class="badge belum_diatur">Nonaktif</span>') + '</td>'
      + '<td style="font-size:11.5px; color:var(--slateLo)">'
        + (u.last_login_at ? esc(u.last_login_at) : "Belum pernah masuk") + '</td>'
      + '<td class="num" style="white-space:nowrap">'
        + '<button class="icon-btn" onclick="editPengguna(' + u.id + ')" aria-label="Ubah ' + esc(u.username) + '">' + svgIcon("edit") + '</button>'
        + '<button class="icon-btn bahaya" onclick="hapusPengguna(' + u.id + ')"'
          + (kunciHapus ? ' disabled' : '') + ' title="' + esc(alasan) + '" aria-label="' + esc(alasan) + '">'
          + svgIcon("trash") + '</button>'
      + '</td>'
      + '</tr>';
  }).join("");

  wadah.innerHTML =
    (d.admin_aktif <= 1
      ? '<div class="warn-box">Hanya ada 1 admin aktif. Kalau akun itu hilang aksesnya, '
        + 'tidak ada lagi yang bisa mengelola aplikasi. Sebaiknya angkat satu admin cadangan.</div>'
      : '')
    + '<div class="table-card"><table style="min-width:860px"><thead><tr>'
    + ["Pengguna","Peran","Akses menu","Gudang","Status","Terakhir masuk",""]
        .map(h=>'<th>'+esc(h)+'</th>').join("")
    + '</tr></thead><tbody>' + baris + '</tbody></table>'
    + '<div class="pagination"><span>' + fmtNum(d.total) + ' akun · ' + fmtNum(d.admin_aktif) + ' admin aktif</span></div>'
    + '</div>';
}

/** Isi dropdown peran dan daftar centang menu dari data server. */
function isiPilihanPengguna(){
  const selRole = $("pRole");
  if(selRole && !selRole.options.length){
    selRole.innerHTML = Object.keys(peranOptions)
      .map(k => '<option value="' + esc(k) + '">' + esc(peranOptions[k]) + '</option>').join("");
    selRole.value = "operator";
  }

  /* Pengelompokan dihitung SEKALI di lingkup fungsi, bukan di dalam blok
   * if di bawah.
   *
   * Sebelumnya perGrup dan grupAda dideklarasikan dengan const di dalam
   * blok itu, lalu dipakai lagi oleh daftar hak hapus di luarnya. Karena
   * const terikat pada bloknya, pemakaian kedua melempar "grupAda is not
   * defined" — dan karena lemparan itu terjadi sebelum onPeranBerubah(),
   * kotak hak hapus TIDAK PERNAH tergambar sama sekali di browser. Uji
   * layar waktu itu belum memanggil fungsi ini, jadi tidak ada yang
   * menangkapnya. Sekarang ada (lihat tools/uji_layar.js). */
  const urut = ["Operasional", "Master", "Sistem"];
  const perGrup = {};
  Object.keys(menuOptions).forEach(id => {
    const g = menuGrupMenu[id] || "Lainnya";
    (perGrup[g] = perGrup[g] || []).push(id);
  });
  const grupAda = urut.filter(g => perGrup[g])
    .concat(Object.keys(perGrup).filter(g => urut.indexOf(g) === -1));

  const daftar = $("pAksesDaftar");
  if(daftar && !daftar.children.length){
    // Dikelompokkan sama dengan sidebar. Sebelumnya daftarnya rata tanpa
    // kelompok, sehingga "Barang" terbaca seolah mewakili seluruh menu
    // Master — padahal Kategori dan kedua Keterangan adalah menu tersendiri
    // yang hanya tinggal di grup yang sama.
    daftar.innerHTML = grupAda.map(g =>
      '<div class="akses-grup">'
      + '<div class="akses-grup-judul">' + esc(g)
        + (g === "Master"
            ? '<span class="akses-grup-catatan">tampil sebagai satu menu Master; '
              + 'isinya sesuai yang dicentang</span>'
            : '')
        + '</div>'
      + '<div class="akses-grup-isi">'
      + perGrup[g].map(id =>
          '<label class="akses-item"><input type="checkbox" value="' + esc(id) + '"'
          + ' onchange="onAksesBerubah()"> ' + esc(menuOptions[id]) + '</label>'
        ).join("")
      + '</div></div>'
    ).join("");
  }

  const daftarHapus = $("pHapusDaftar");
  if(daftarHapus){
    daftarHapus.innerHTML = grupAda.map(g =>
      '<div class="akses-grup">'
      + '<div class="akses-grup-judul">' + esc(g) + '</div>'
      + '<div class="akses-grup-isi">'
      + perGrup[g].map(id =>
          '<label class="akses-item"><input type="checkbox" value="' + esc(id) + '"'
          + ' onchange="onHapusBerubah()"> ' + esc(menuOptions[id]) + '</label>'
        ).join("")
      + '</div></div>'
    ).join("");
  }
  const daftarGd = $("pGudangDaftar");
  if(daftarGd){
    daftarGd.innerHTML = '<div class="akses-grup"><div class="akses-grup-isi">'
      + gudangOpsi.map(g =>
          '<label class="akses-item"><input type="checkbox" value="' + Number(g.id) + '"'
          + ' onchange="onGudangBerubah()"> ' + esc(g.nama) + '</label>'
        ).join("")
      + '</div></div>';
  }

  onPeranBerubah();
}

/**
 * Keterangan di bawah kotak gudang.
 *
 * Yang paling perlu terbaca di sini adalah keadaan KOSONG: tidak dicentang
 * apa pun bukan berarti "semua gudang", melainkan gudang bawaan saja. Tanpa
 * kalimat itu, admin wajar mengira kotak kosong sama dengan tanpa batas —
 * dan yang tanpa batas di sini adalah seluruh isi gudang lain.
 */
function onGudangBerubah(){
  const kaki = $("pGudangKaki");
  if(!kaki) return;
  const role = $("pRole") ? $("pRole").value : "operator";

  if(role === "admin"){
    kaki.textContent = "Admin selalu bisa membuka seluruh gudang.";
    return;
  }

  const dipilih = gudangTerpilih();
  const nama = (id) => {
    const g = gudangOpsi.find(x => Number(x.id) === Number(id));
    return g ? g.nama : ("Gudang " + id);
  };
  const bawaan = gudangOpsi.length ? nama(gudangOpsi[0].id) : "gudang pertama";

  kaki.textContent = dipilih.length
    ? "Bisa membuka: " + dipilih.map(nama).join(", ")
      + ". Gudang lain tidak terlihat sama sekali, termasuk stok dan log aktivitasnya."
    : "Tidak ada yang dicentang \u2014 akun ini hanya mendapat " + bawaan
      + ", sama seperti sebelumnya. Kosong BUKAN berarti semua gudang.";
}

function gudangTerpilih(){
  const d = $("pGudangDaftar");
  if(!d) return [];
  return Array.from(d.querySelectorAll("input:checked")).map(i => Number(i.value));
}

function setGudangTerpilih(daftarId){
  const d = $("pGudangDaftar");
  if(!d) return;
  const pilih = (Array.isArray(daftarId) ? daftarId : []).map(Number);
  d.querySelectorAll("input").forEach(i => {
    i.checked = pilih.indexOf(Number(i.value)) !== -1;
  });
  onGudangBerubah();
}

function lencanaPeran(role){
  if(role === "admin"){
    return '<span class="badge kritis" style="background:#E4EDF1;color:var(--biru);border-color:#C6DAE2">Admin</span>';
  }
  if(role === "viewer"){
    return '<span class="badge rendah">Hanya baca</span>';
  }
  return '<span class="badge belum_diatur">Operator</span>';
}

/** Ringkasan menu yang benar-benar terbuka untuk satu akun. */
function ringkasAkses(u){
  if(u.role === "admin"){
    return '<span style="font-size:11.5px; color:var(--slateLo)">Semua menu</span>'
      + '<div class="item-sub" style="font-family:Inter">boleh hapus di mana pun</div>';
  }
  const efektif = u.akses_efektif || [];
  if(!efektif.length){
    return '<span class="badge kritis">Tidak ada menu</span>';
  }
  const diatur = (u.akses || []).length > 0;
  const nama = efektif.map(id => menuOptions[id] || id);
  const tampil = nama.slice(0, 3).join(", ") + (nama.length > 3 ? " +" + (nama.length - 3) + " lagi" : "");
  /* Hak hapus disebut terpisah dan selalu, termasuk ketika nihil: yang
   * membaca tabel ini sedang memeriksa siapa bisa apa, dan "tidak ada" sama
   * pentingnya dengan daftarnya. */
  const bolehH = u.hapus_efektif || [];
  const barisHapus = bolehH.length
    ? '<div class="item-sub" style="font-family:Inter; color:var(--danger)">'
        + 'boleh hapus: ' + esc(bolehH.map(id => menuOptions[id] || id).join(", ")) + '</div>'
    : '';

  return '<div style="font-size:11.5px">' + esc(tampil) + '</div>'
    + '<div class="item-sub" style="font-family:Inter">'
      + (diatur ? fmtNum(efektif.length) + ' menu dipilih' : 'bawaan · ' + fmtNum(efektif.length) + ' menu')
      + (u.boleh_tulis ? '' : ' · hanya baca') + '</div>'
    + barisHapus;
}

/**
 * Admin selalu punya seluruh menu, jadi daftar centangnya dimatikan supaya
 * tidak terlihat seolah pilihannya berpengaruh.
 */
function onPeranBerubah(){
  const role   = $("pRole") ? $("pRole").value : "operator";
  const kotak  = $("pAksesKotak");
  const daftar = $("pAksesDaftar");
  if(!kotak || !daftar) return;

  const adminPenuh = role === "admin";
  kotak.classList.toggle("mati", adminPenuh);
  daftar.querySelectorAll("input").forEach(i => { i.disabled = adminPenuh; });
  kotak.querySelectorAll(".akses-aksi button").forEach(b => { b.disabled = adminPenuh; });

  /* Hak hapus hanya bisa diatur untuk peran operator. Admin memilikinya di
   * mana saja karena perannya, dan "hanya baca" tidak menghapus di mana pun
   * — dua-duanya dimatikan supaya centangnya tidak terlihat seolah
   * berpengaruh. */
  /* Admin membuka seluruh gudang karena perannya, jadi centangnya dimatikan
   * — bukan disembunyikan, supaya terbaca bahwa haknya memang ada dan bukan
   * sedang kosong. Peran "hanya baca" tetap bisa dibatasi gudangnya: ia
   * tidak mengubah apa pun, tapi tetap MELIHAT, dan melihat isi gudang lain
   * justru yang dilarang di sini. */
  const kotakG  = $("pGudangKotak");
  const daftarG = $("pGudangDaftar");
  if(kotakG && daftarG){
    const adminGd = role === "admin";
    kotakG.classList.toggle("mati", adminGd);
    daftarG.querySelectorAll("input").forEach(i => { i.disabled = adminGd; });
  }
  onGudangBerubah();

  const kotakH  = $("pHapusKotak");
  const daftarH = $("pHapusDaftar");
  if(kotakH && daftarH){
    const terkunci = role !== "operator";
    kotakH.classList.toggle("mati", terkunci);
    daftarH.querySelectorAll("input").forEach(i => { i.disabled = terkunci; });
    kotakH.querySelectorAll(".akses-aksi button").forEach(b => { b.disabled = terkunci; });
  }

  onAksesBerubah();
}

/**
 * Hak hapus hanya berarti pada menu yang bisa dibuka akun ini.
 *
 * Centang hapus pada menu yang tidak terbuka tidak melakukan apa pun —
 * server memotongnya juga — jadi di sini centangnya dilepas dan dimatikan,
 * supaya layar tidak menjanjikan sesuatu yang tidak terjadi.
 */
function onHapusBerubah(){
  const kaki    = $("pHapusKaki");
  const daftarH = $("pHapusDaftar");
  if(!kaki || !daftarH) return;
  const role = $("pRole") ? $("pRole").value : "operator";

  if(role === "admin"){
    kaki.textContent = "Admin selalu bisa menghapus di menu mana pun.";
    return;
  }
  if(role === "viewer"){
    kaki.textContent = "Akun \u0022hanya baca\u0022 tidak bisa menghapus apa pun.";
    return;
  }

  const terbuka = aksesTerpilih();
  const efektif = terbuka.length ? terbuka : menuBawaan;

  daftarH.querySelectorAll("input").forEach(i => {
    const bisa = efektif.indexOf(i.value) !== -1;
    i.disabled = !bisa;
    if(!bisa) i.checked = false;
  });

  const dipilih = hapusTerpilih();
  kaki.textContent = dipilih.length
    ? dipilih.length + " menu boleh dihapus isinya: "
      + dipilih.map(id => menuOptions[id] || id).join(", ")
      + ". Penghapusan di menu lain tetap ditolak server."
    : "Tidak ada \u2014 akun ini tidak bisa menghapus apa pun, sama seperti sebelumnya.";
}

function hapusTerpilih(){
  const daftarH = $("pHapusDaftar");
  if(!daftarH) return [];
  return Array.from(daftarH.querySelectorAll("input:checked")).map(i => i.value);
}

function pilihSemuaHapus(semua){
  const daftarH = $("pHapusDaftar");
  if(!daftarH) return;
  // Yang dimatikan tidak ikut: menunya memang tidak terbuka untuk akun ini.
  daftarH.querySelectorAll("input").forEach(i => {
    if(!i.disabled) i.checked = !!semua;
  });
  onHapusBerubah();
}

function setHapusTerpilih(daftarId){
  const daftarH = $("pHapusDaftar");
  if(!daftarH) return;
  const pilih = Array.isArray(daftarId) ? daftarId : [];
  daftarH.querySelectorAll("input").forEach(i => {
    i.checked = pilih.indexOf(i.value) !== -1;
  });
  onHapusBerubah();
}

function onAksesBerubah(){
  const kaki = $("pAksesKaki");
  if(!kaki) return;
  const role = $("pRole") ? $("pRole").value : "operator";

  if(role === "admin"){
    kaki.textContent = "Admin selalu bisa membuka semua menu, termasuk Pengguna.";
    return;
  }
  const dipilih = aksesTerpilih();
  const catatan = role === "viewer"
    ? " Akun ini hanya bisa melihat — semua tombol simpan dan hapus ditolak server."
    : "";

  // Tombol Master muncul bila ADA SATU saja sub-halamannya yang dicentang.
  // Disebut supaya tidak lagi terlihat seperti izin yang tidak bekerja.
  const subMasterDipilih = dipilih.filter(id => menuGrupMenu[id] === "Master");
  const tentangMaster = subMasterDipilih.length
    ? " Menu Master akan muncul dengan " + subMasterDipilih.length + " tab: "
      + subMasterDipilih.map(id => menuOptions[id] || id).join(", ") + "."
    : " Menu Master tidak akan muncul.";

  kaki.textContent = dipilih.length
    ? dipilih.length + " menu dipilih." + tentangMaster + catatan
    : "Tidak ada yang dicentang — akun ini mendapat menu bawaan ("
      + menuBawaan.length + " menu, tanpa Log aktivitas)." + catatan;

  // Mencabut akses sebuah menu harus ikut mencabut hak hapusnya, tanpa admin
  // perlu ingat membuka kotak kedua.
  onHapusBerubah();
}

function aksesTerpilih(){
  const daftar = $("pAksesDaftar");
  if(!daftar) return [];
  return Array.from(daftar.querySelectorAll("input:checked")).map(i => i.value);
}

function pilihSemuaAkses(semua){
  const daftar = $("pAksesDaftar");
  if(!daftar) return;
  daftar.querySelectorAll("input").forEach(i => { i.checked = !!semua; });
  onAksesBerubah();
}

function setAksesTerpilih(daftarId){
  const daftar = $("pAksesDaftar");
  if(!daftar) return;
  const set = daftarId || [];
  daftar.querySelectorAll("input").forEach(i => { i.checked = set.indexOf(i.value) !== -1; });
}

function editPengguna(id){
  const u = penggunaRows.find(x => x.id === id);
  if(!u) return;
  editPenggunaId = id;
  $("pUser").value  = u.username;
  $("pNama").value  = u.nama_lengkap;
  $("pRole").value  = u.role;
  $("pAktif").value = String(u.aktif);
  setAksesTerpilih(u.akses || []);
  setHapusTerpilih(u.hapus || []);
  setGudangTerpilih(u.gudang || []);
  onPeranBerubah();
  $("pSandi").value = "";
  $("pSandi").placeholder = "Biarkan kosong untuk mempertahankan password";
  $("pSandiCatatan").style.display = "block";
  $("pSubmit").innerHTML = svgIcon("edit") + "Simpan perubahan";
  $("pBatal").style.display = "inline-flex";
  $("pForm").scrollIntoView({ behavior:"smooth", block:"center" });
}

function batalEditPengguna(){ resetFormPengguna(); }

function resetFormPengguna(){
  editPenggunaId = null;
  ["pUser","pNama","pSandi"].forEach(id => { if($(id)) $(id).value = ""; });
  if($("pRole"))  $("pRole").value = "operator";
  if($("pAktif")) $("pAktif").value = "1";
  setAksesTerpilih([]);
  setHapusTerpilih([]);
  setGudangTerpilih([]);
  onPeranBerubah();
  if($("pSandi")) $("pSandi").placeholder = "Minimal 8 karakter";
  if($("pSandiCatatan")) $("pSandiCatatan").style.display = "none";
  if($("pSubmit")) $("pSubmit").innerHTML = svgIcon("plus") + "Tambah akun";
  if($("pBatal"))  $("pBatal").style.display = "none";
}

async function submitPengguna(e){
  e.preventDefault();
  const body = {
    id:           editPenggunaId || 0,
    username:     $("pUser").value.trim(),
    nama_lengkap: $("pNama").value.trim(),
    role:         $("pRole").value,
    aktif:        $("pAktif").value === "1",
    password:     $("pSandi").value,
    akses:        aksesTerpilih(),
    hapus:        hapusTerpilih(),
    gudang:       gudangTerpilih()
  };
  if(!body.username || !body.nama_lengkap){
    toast("Username dan nama lengkap wajib diisi.", "err"); return;
  }
  if(!editPenggunaId && body.password.length < 8){
    toast("Password minimal 8 karakter untuk akun baru.", "err"); return;
  }

  const tbl = $("pSubmit");
  if(tbl) tbl.disabled = true;
  setSaveStatus("saving");
  try{
    const res = await API.post("pengguna/save.php", body);
    setSaveStatus("ok");
    toast(res.pesan || "Tersimpan.");
    resetFormPengguna();
    refreshPengguna();
  }catch(err){ tampilGalat(err); }
  finally{ if(tbl) tbl.disabled = false; }
}

async function hapusPengguna(id){
  const u = penggunaRows.find(x => x.id === id);
  if(!u) return;
  const ok = await konfirmasi(
    'Hapus akun "' + u.username + '"?',
    "Akun dihapus permanen dan orang ini tidak bisa masuk lagi. "
    + "Catatan transaksi yang pernah dibuatnya tetap tersimpan. "
    + "Untuk menutup akses sementara, pakai status Nonaktif.",
    "Hapus akun"
  );
  if(!ok) return;
  setSaveStatus("saving");
  try{
    const res = await API.post("pengguna/delete.php", { id:id });
    setSaveStatus("ok");
    toast(res.pesan || "Dihapus.");
    refreshPengguna();
  }catch(e){ tampilGalat(e); }
}

/* ---------------------------------------------------------------- */
/* Router & init                                                      */
/* ---------------------------------------------------------------- */
function renderContent(){
  if(tabMilikMaster(tab)) pasangKerangkaMaster();
  if(tab==="dashboard") renderDashboard();
  else if(tab==="masuk") renderTransaksiTab("masuk");
  else if(tab==="keluar") renderTransaksiTab("keluar");
  else if(tab==="riwayat") renderRiwayat();
  else if(tab==="pertukaran") renderPertukaran();
  else if(tab==="retur") renderRetur();
  else if(tab==="deadstok") renderDeadstok();
  else if(tab==="opname") renderOpname();
  else if(tab==="aktivitas") renderAktivitas();
  else if(tab==="master") renderMaster();
  else if(tab==="kategori") renderKategori();
  else if(tab==="minimal") renderMinimal();
  else if(tab==="ket_masuk") renderKeterangan("masuk");
  else if(tab==="ket_keluar") renderKeterangan("keluar");
  else if(tab==="ket_retur") renderKeterangan("retur");
  else if(tab==="pengguna") renderPengguna();
}

/** Deretan tab Master + wadah kosong untuk sub-halamannya. */
function pasangKerangkaMaster(){
  const sub = subMaster();
  $("content").innerHTML =
    '<div class="sub-tabs" role="tablist">'
    + sub.map(t =>
        '<button type="button" class="sub-tab' + (t.id === tab ? ' aktif' : '') + '"'
        + ' role="tab" aria-selected="' + (t.id === tab) + '"'
        + ' data-tab="' + t.id + '">' + esc(t.label) + '</button>'
      ).join("")
    + '</div>'
    + '<div id="masterIsi"></div>';
}

function init(){
  // Akun yang tidak punya akses ke Dashboard dibuka di menu pertama yang
  // memang boleh dibukanya, bukan di halaman kosong.
  const boleh = tabTerlihat();
  if(boleh.length && !bolehMenu(tab)) tab = boleh[0].id;

  renderNav();
  judulHalaman();
  if(boleh.length) renderContent();
  else $("content").innerHTML = '<div class="info-box">Akun ini belum diberi akses '
    + 'ke menu mana pun. Hubungi admin.</div>';
  setSaveStatus("ok");

  const buka  = $("sisiBuka");
  const tutup = $("sisiTutup");
  const tirai = $("sisiTirai");
  if(buka)  buka.addEventListener("click", bukaSisi);
  if(tutup) tutup.addEventListener("click", tutupSisi);
  if(tirai) tirai.addEventListener("click", tutupSisi);

  document.addEventListener("keydown", function(e){
    if(e.key === "Escape") tutupSisi();
  });
}

document.addEventListener("click", function(e){
  if(!e.target.closest(".picker-wrap")){
    document.querySelectorAll(".picker-list").forEach(el => el.style.display = "none");
  }

  // Menu sisi.
  const nav = e.target.closest && e.target.closest("[data-tab]");
  if(nav){ switchTab(nav.getAttribute("data-tab")); return; }

  // Kartu statistik yang menyaring tabel.
  const kartu = e.target.closest && e.target.closest("[data-statklik]");
  if(kartu){
    const s = kartu.getAttribute("data-statklik");
    dashFilters.status = dashFilters.status === s ? "semua" : s;
    dashFilters.page = 1;
    const sel = $("dashStatus");
    if(sel) sel.value = dashFilters.status;
    refreshDashboard();
    const hasil = $("dashResults");
    if(hasil) hasil.scrollIntoView({ behavior:"smooth", block:"start" });
    return;
  }

  // Centang baris pada tabel review impor PDF.
  const kotak = e.target.closest && e.target.closest("[data-pilih]");
  if(kotak){
    const i = Number(kotak.getAttribute("data-pilih"));
    if(pdfImport.rows[i]){
      pdfImport.rows[i].pilih = kotak.checked;
      const tr = kotak.closest("tr");
      if(tr) tr.classList.toggle("tak-dipilih", !kotak.checked);
      ringkasPilihan();
    }
    return;
  }
  if(e.target.id === "pdfPilihSemua"){ setPilihSemua(e.target.checked); return; }

  // Ikon pertukaran -> dialog perbandingan produk lama vs baru.
  const tbTukar = e.target.closest && e.target.closest("[data-tukar]");
  if(tbTukar){ bukaDialogTukar(Number(tbTukar.getAttribute("data-tukar"))); return; }

  // Angka MASUK / KELUAR di dashboard -> popup riwayat.
  // Didelegasikan dari document supaya tetap bekerja setelah tabel
  // dirender ulang oleh filter atau paginasi.
  const tombol = e.target.closest && e.target.closest("[data-riwayat]");
  if(tombol){
    bukaRiwayat(
      Number(tombol.getAttribute("data-id")),
      tombol.getAttribute("data-riwayat"),
      tombol.getAttribute("data-nama")
    );
  }
});

init();
