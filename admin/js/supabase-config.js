// Supabase configuration for BATHE Ń BARK (Admin Portal)
const SUPABASE_URL = 'https://zecvnqpfgsichtopmlzn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InplY3ZucXBmZ3NpY2h0b3BtbHpuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMjkyNzcsImV4cCI6MjExMTcwNTI3N30.NTvuQc94RusoJn-VcSNPM5u3zosm-QPepvJ--0H3FN0';

window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
