import { describe, expect, test } from 'vitest';
import { supabaseApiUrl } from './supabaseUrl.js';

describe('supabaseApiUrl', () => {
  test('keeps a correct project URL', () => {
    expect(supabaseApiUrl('https://abcd1234.supabase.co')).toBe('https://abcd1234.supabase.co');
  });
  test('drops paths, trailing slashes and spaces', () => {
    expect(supabaseApiUrl(' https://abcd1234.supabase.co/rest/v1/ ')).toBe('https://abcd1234.supabase.co');
  });
  test('turns a dashboard link into the API URL', () => {
    expect(supabaseApiUrl('https://supabase.com/dashboard/project/abcd1234/settings/api-keys')).toBe(
      'https://abcd1234.supabase.co'
    );
  });
  test('leaves local Supabase and empty values alone', () => {
    expect(supabaseApiUrl('http://127.0.0.1:54321')).toBe('http://127.0.0.1:54321');
    expect(supabaseApiUrl(undefined)).toBe('');
  });
});
