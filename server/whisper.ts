import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

function resolveWhisperBinary(): string | null {
  const configured = process.env.WHISPER_BIN?.trim();
  if (configured && fs.existsSync(configured)) {
    return configured;
  }

  const candidates = [
    path.resolve(process.cwd(), 'whisper/Release/whisper-cli.exe'),
    path.resolve(process.cwd(), 'whisper/Release/whisper-cli'),
    path.resolve(process.cwd(), 'whisper/whisper-cli.exe'),
    path.resolve(process.cwd(), 'whisper/whisper-cli'),
    path.resolve(process.cwd(), 'whisper/Release/main.exe'),
    path.resolve(process.cwd(), 'whisper/main.exe'),
    path.resolve(process.cwd(), 'whisper/main'),
    path.resolve(process.cwd(), 'bin/whisper-cli.exe'),
    path.resolve(process.cwd(), 'bin/whisper-cli'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  // Fallback to PATH lookup ('whisper-cli' or 'main')
  return configured || 'whisper-cli';
}

function resolveWhisperModel(): string | null {
  const configured = process.env.WHISPER_MODEL?.trim();
  if (configured && fs.existsSync(configured)) {
    const stat = fs.statSync(configured);
    if (stat.isFile()) return configured;
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(configured);
      const binFile = entries.find((f) => /^ggml.*\.bin$/i.test(f));
      if (binFile) return path.join(configured, binFile);
    }
  }

  const candidates = [
    path.resolve(process.cwd(), 'models/ggml-base.en.bin'),
    path.resolve(process.cwd(), 'models/ggml-tiny.en.bin'),
    path.resolve(process.cwd(), 'models/ggml-base.bin'),
    path.resolve(process.cwd(), 'models/ggml-small.en.bin'),
    path.resolve(process.cwd(), 'whisper/models/ggml-base.en.bin'),
    path.resolve(process.cwd(), 'whisper/models/ggml-tiny.en.bin'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

export async function transcribeWithWhisperCpp(wavBuffer: Buffer): Promise<string> {
  if (!wavBuffer || wavBuffer.length < 44) {
    throw new Error('Recorded audio is empty or too short.');
  }

  const modelPath = resolveWhisperModel();
  if (!modelPath) {
    throw new Error(
      'Local whisper.cpp model not found. Download a GGML model (e.g. ggml-base.en.bin) into ./models/ or set WHISPER_MODEL in .env.'
    );
  }

  const binary = resolveWhisperBinary() || 'whisper-cli';
  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'fl-whisper-'));
  const wavPath = path.join(tempDir, 'input.wav');
  const outPrefix = path.join(tempDir, 'output');
  const outTxtPath = `${outPrefix}.txt`;

  try {
    await fs.promises.writeFile(wavPath, wavBuffer);

    await execFileAsync(
      binary,
      ['-m', modelPath, '-f', wavPath, '-otxt', '-of', outPrefix, '-np', '-nt'],
      { timeout: 60000, maxBuffer: 4 * 1024 * 1024 }
    );

    if (!fs.existsSync(outTxtPath)) {
      throw new Error('whisper.cpp finished without producing a transcript file.');
    }

    const rawTranscript = await fs.promises.readFile(outTxtPath, 'utf-8');
    const cleaned = rawTranscript.replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      throw new Error('No speech was detected in the recording. Please try speaking closer to the microphone.');
    }
    return cleaned;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      throw new Error(
        `Local whisper.cpp executable ("${binary}") was not found. Place whisper-cli in ./whisper/ or set WHISPER_BIN in .env.`
      );
    }
    throw err instanceof Error ? err : new Error('Local whisper.cpp transcription failed.');
  } finally {
    await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
