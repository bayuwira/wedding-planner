-- Local testing snippet: inserts 16 mock guests (with varied RSVP statuses & invite codes)
-- and 14 linked wishes so you can test pagination, catering pax, and RSVP editing.
-- Safe to run multiple times (idempotent on invite_code).
-- To clean up later, run the cleanup block at the bottom.

with inserted_guests as (
  insert into public.guests (name, phone, group_name, address, invited, rsvp_status, pax, max_pax, invite_code, rsvp_updated_at, notes)
  values
    ('Bapak Made Wijaya & Ibu', '081234560001', 'Keluarga Pria', 'Br. Tengah, Ubud', true, 'hadir', 2, 2, 'mock-made-wijaya', now() - interval '5 days', '[MOCK_RSVP_SEED]'),
    ('Putu Adi Pratama', '081234560002', 'Teman Pria', 'Denpasar Selatan', true, 'hadir', 2, 2, 'mock-putu-adi', now() - interval '4 days 18 hours', '[MOCK_RSVP_SEED]'),
    ('Ni Luh Putu Sari Dewi', '081234560003', 'Teman Wanita', 'Seminyak, Badung', true, 'hadir', 1, 2, 'mock-luh-sari', now() - interval '4 days 6 hours', '[MOCK_RSVP_SEED]'),
    ('Keluarga Bpk. Ketut Darma', '081234560004', 'Tetua Adat', 'Br. Kaja, Gianyar', true, 'hadir', 4, 4, 'mock-ketut-darma', now() - interval '3 days 20 hours', '[MOCK_RSVP_SEED]'),
    ('Rizky & Dinda', '081234560005', 'Rekan Kerja', 'Jakarta Selatan', true, 'tidak', 1, 2, 'mock-rizky-dinda', now() - interval '3 days 12 hours', '[MOCK_RSVP_SEED]'),
    ('Komang Arya Saputra', '081234560006', 'Teman Pria', 'Sanur, Denpasar', true, 'hadir', 2, 2, 'mock-komang-arya', now() - interval '3 days', '[MOCK_RSVP_SEED]'),
    ('Gek Ayu Prameswari', '081234560007', 'Keluarga Wanita', 'Tabanan', true, 'hadir', 3, 3, 'mock-gek-ayu', now() - interval '2 days 14 hours', '[MOCK_RSVP_SEED]'),
    ('Kadek Bagus Mahendra', '081234560008', 'Rekan Kerja', 'Canggu', true, 'hadir', 1, 2, 'mock-kadek-bagus', now() - interval '2 days 5 hours', '[MOCK_RSVP_SEED]'),
    ('Ibu Wayan Suarningsih', '081234560009', 'Tetangga', 'Br. Tengah, Gianyar', true, 'hadir', 2, 2, 'mock-wayan-suar', now() - interval '1 day 22 hours', '[MOCK_RSVP_SEED]'),
    ('Dr. Agung Ngurah', '081234560010', 'VIP', 'Renon, Denpasar', true, 'tidak', 1, 2, 'mock-agung-ngurah', now() - interval '1 day 16 hours', '[MOCK_RSVP_SEED]'),
    ('Nadia & Kevin', '081234560011', 'Teman Wanita', 'Surabaya', true, 'hadir', 2, 2, 'mock-nadia-kevin', now() - interval '1 day 9 hours', '[MOCK_RSVP_SEED]'),
    ('Wayan Eka Saputra', '081234560012', 'Teman Pria', 'Kuta', true, 'hadir', 2, 3, 'mock-wayan-eka', now() - interval '20 hours', '[MOCK_RSVP_SEED]'),
    ('Desak Putu Ratih', '081234560013', 'Keluarga Wanita', 'Bangli', true, 'hadir', 2, 2, 'mock-desak-ratih', now() - interval '12 hours', '[MOCK_RSVP_SEED]'),
    ('Bapak Nyoman Sudira', '081234560014', 'VIP', 'Ubud', true, 'hadir', 2, 2, 'mock-nyoman-sudira', now() - interval '4 hours', '[MOCK_RSVP_SEED]'),
    ('Tania Maharani', '081234560015', 'Rekan Kerja', 'Bandung', true, 'belum', 1, 2, 'mock-tania-m', null, '[MOCK_RSVP_SEED]'),
    ('Gusti Ngurah Oka', '081234560016', 'Teman Pria', 'Jimbaran', true, 'belum', 1, 2, 'mock-gusti-oka', null, '[MOCK_RSVP_SEED]')
  on conflict do nothing
  returning id, name, invite_code, rsvp_status, rsvp_updated_at
)
insert into public.wishes (guest_id, sender_name, message, attendance_snapshot, is_visible, created_at)
select
  g.id,
  g.name,
  case g.invite_code
    when 'mock-made-wijaya' then 'Om Swastyastu, selamat menempuh hidup baru untuk kedua mempelai. Semoga selalu harmonis, sehat, dan berbahagia.'
    when 'mock-putu-adi' then 'Congrats bro & sist! Lancar sampai hari H, see you in Bali!'
    when 'mock-luh-sari' then 'Happy wedding! Wishing you both a lifetime of love, laughter, and endless blessings.'
    when 'mock-ketut-darma' then 'Rahajeng pawiwahan, dumogi langgeng riwekasan lan ngamolihang kerahayuan sareng kulawarga.'
    when 'mock-rizky-dinda' then 'Maaf belum bisa hadir langsung ke Bali karena jadwal kerja di Jakarta, tapi doa terbaik selalu menyertai kalian berdua!'
    when 'mock-komang-arya' then 'Selamat berbahagia! Gak sabar ikut merayakan hari spesial kalian.'
    when 'mock-gek-ayu' then 'Selamat menempuh hidup baru! Semoga menjadi keluarga yang rukun dan penuh berkah.'
    when 'mock-kadek-bagus' then 'Best wishes to the lovely couple! Sampai ketemu di acara nanti.'
    when 'mock-wayan-suar' then 'Selamat ya nak, semoga lancar semua upacara adat hingga resepsinya.'
    when 'mock-agung-ngurah' then 'Turut berbahagia atas pernikahan ananda berdua. Mohon maaf berhalangan hadir karena tugas luar kota.'
    when 'mock-nadia-kevin' then 'So excited for you two! Wishing you a joyful wedding celebration in Bali.'
    when 'mock-wayan-eka' then 'Gas hadir! Semoga langgeng sampai kakek nenek.'
    when 'mock-desak-ratih' then 'Rahajeng nyalanin grahasta asrama, semoga selalu saling melengkapi dalam suka dan duka.'
    when 'mock-nyoman-sudira' then 'Selamat menempuh lembaran baru bersama. Om Shanti, Shanti, Shanti, Om.'
  end,
  case when g.rsvp_status in ('hadir', 'tidak') then g.rsvp_status else null end,
  true,
  coalesce(g.rsvp_updated_at, now())
from inserted_guests g
where g.invite_code <> 'mock-tania-m' and g.invite_code <> 'mock-gusti-oka';

-- =====================================================================
-- CLEANUP (run when done testing):
-- delete from public.wishes where guest_id in (select id from public.guests where notes = '[MOCK_RSVP_SEED]');
-- delete from public.guests where notes = '[MOCK_RSVP_SEED]';
-- =====================================================================
