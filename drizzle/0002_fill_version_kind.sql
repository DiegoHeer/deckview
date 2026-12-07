-- Custom SQL migration file, put your code below! --
-- Versions made before 0001 store their type only in original.<kind>.
UPDATE `deck_version`
SET `kind` = substr(`file_path`, instr(`file_path`, 'original.') + 9)
WHERE substr(`file_path`, instr(`file_path`, 'original.') + 9) IN ('html', 'zip', 'pptx');
