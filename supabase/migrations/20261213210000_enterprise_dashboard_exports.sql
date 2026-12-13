-- Extend the metadata-only export audit to cover Enterprise report formats.
-- No exported metrics or personal data are stored in this table.
alter table public.barbershop_data_exports
  drop constraint if exists barbershop_data_exports_export_format_check;

alter table public.barbershop_data_exports
  add constraint barbershop_data_exports_export_format_check
  check (export_format in ('json', 'csv', 'xls', 'pdf'));

comment on column public.barbershop_data_exports.export_format is
  'Export format: json, csv, xls (Excel-compatible SpreadsheetML), or pdf.';
