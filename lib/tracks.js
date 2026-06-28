const fs = require('fs');
const path = require('path');
const { supabase, isCloud, BUCKET } = require('./supabase');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
const DATA_PATH = path.join(__dirname, '..', 'data', 'tracks.json');

if (!isCloud) {
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  if (!fs.existsSync(path.dirname(DATA_PATH))) fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  if (!fs.existsSync(DATA_PATH)) fs.writeFileSync(DATA_PATH, '[]');
}

function nextId(tracks) {
  return tracks.length ? Math.max(...tracks.map(t => t.id)) + 1 : 1;
}

function sortTracks(tracks) {
  return tracks.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

async function getAllTracks() {
  if (!isCloud) {
    return sortTracks(JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')));
  }

  const { data, error } = await supabase
    .from('tracks')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data || [];
}

async function getTrack(id) {
  if (!isCloud) {
    return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')).find(t => t.id === Number(id)) || null;
  }

  const { data, error } = await supabase
    .from('tracks')
    .select('*')
    .eq('id', Number(id))
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

async function createTrack({ title, artist, description, filename, originalName, mimeType, fileSize, filePath, fileBuffer }) {
  if (!isCloud) {
    const tracks = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    const track = {
      id: nextId(tracks),
      title,
      artist,
      description,
      filename,
      original_name: originalName,
      mime_type: mimeType,
      file_size: fileSize,
      created_at: new Date().toISOString(),
    };
    tracks.push(track);
    fs.writeFileSync(DATA_PATH, JSON.stringify(tracks, null, 2));
    return track;
  }

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filename, fileBuffer, { contentType: mimeType, upsert: false });

  if (uploadError) throw new Error(uploadError.message);

  const { data, error } = await supabase
    .from('tracks')
    .insert({
      title,
      artist,
      description,
      filename,
      original_name: originalName,
      mime_type: mimeType,
      file_size: fileSize,
    })
    .select()
    .single();

  if (error) {
    await supabase.storage.from(BUCKET).remove([filename]);
    throw new Error(error.message);
  }

  return data;
}

async function updateTrack(id, { title, artist, description }) {
  if (!isCloud) {
    const tracks = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    const index = tracks.findIndex(t => t.id === Number(id));
    if (index === -1) return null;

    tracks[index] = { ...tracks[index], title, artist, description };
    fs.writeFileSync(DATA_PATH, JSON.stringify(tracks, null, 2));
    return tracks[index];
  }

  const { data, error } = await supabase
    .from('tracks')
    .update({ title, artist, description })
    .eq('id', Number(id))
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

async function deleteTrack(id) {
  if (!isCloud) {
    const tracks = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    const index = tracks.findIndex(t => t.id === Number(id));
    if (index === -1) return false;

    const track = tracks[index];
    const filePath = path.join(UPLOAD_DIR, track.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    tracks.splice(index, 1);
    fs.writeFileSync(DATA_PATH, JSON.stringify(tracks, null, 2));
    return true;
  }

  const track = await getTrack(id);
  if (!track) return false;

  await supabase.storage.from(BUCKET).remove([track.filename]);

  const { error } = await supabase.from('tracks').delete().eq('id', Number(id));
  if (error) throw new Error(error.message);
  return true;
}

function getPublicUrl(filename) {
  if (!isCloud) return `/uploads/${filename}`;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(filename);
  return data.publicUrl;
}

function cleanupLocalFile(filePath) {
  if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

module.exports = {
  isCloud,
  UPLOAD_DIR,
  getAllTracks,
  getTrack,
  createTrack,
  updateTrack,
  deleteTrack,
  getPublicUrl,
  cleanupLocalFile,
};
