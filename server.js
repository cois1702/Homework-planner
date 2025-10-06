const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));


// Serve frontend
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------------- Persistent DB ----------------
const DB_FILE = path.join(__dirname, 'db.json');

function readDB() {
    if (!fs.existsSync(DB_FILE)) {
        const initialData = { teachers: [], tasks: [], announcements: [], uploads: [] };
        fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
        return initialData;
    }
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeDB(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// ---------------- Teacher Routes ----------------
app.post('/api/register', (req, res) => {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.json({ error: 'Fill all fields' });

    const database = readDB();
    if (database.teachers.find(t => t.email === email)) return res.json({ error: 'Email already exists' });

    const newTeacher = { id: Date.now().toString(), name, email, password };
    database.teachers.push(newTeacher);
    writeDB(database);

    res.json({ message: 'Teacher registered!' });
});

app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    const database = readDB();
    const user = database.teachers.find(t => t.email === email && t.password === password);
    if (!user) return res.json({ error: 'Invalid credentials' });

    res.json({ user });
});

// ---------------- Task Routes ----------------
app.post('/api/task', (req, res) => {
    const { grade, classLetter, subject, description, dueDate, teacher } = req.body;
    if (!grade || !classLetter || !subject || !description || !dueDate || !teacher || !teacher.id) {
        return res.json({ error: 'Missing task details or teacher info' });
    }

    const database = readDB();
    const newTask = {
        id: Date.now().toString(),
        grade: String(grade),
        classLetter: String(classLetter),
        subject,
        description,
        dueDate,
        done: false,
        teacher: { id: teacher.id, name: teacher.name },
        createdAt: new Date().toISOString()
    };

    database.tasks.push(newTask);
    writeDB(database);
    res.json({ message: 'Task added!' });
});

app.put('/api/task/:id/done', (req, res) => {
    const database = readDB();
    const task = database.tasks.find(t => t.id === req.params.id);
    if (!task) return res.json({ error: 'Task not found' });

    task.done = !task.done;
    writeDB(database);
    res.json({ message: 'Task updated!' });
});

app.delete('/api/task/:id', (req, res) => {
    const database = readDB();
    const index = database.tasks.findIndex(t => t.id === req.params.id);
    if (index === -1) return res.json({ error: 'Task not found' });

    database.tasks.splice(index, 1);
    writeDB(database);
    res.json({ message: 'Task deleted!' });
});

app.get('/api/tasks', (req, res) => {
    const database = readDB();
    res.json(database.tasks);
});

app.get('/api/tasks/student', (req, res) => {
    const { grade, classLetter } = req.query;
    const database = readDB();
    const gradeStr = String(grade);
    const classUpper = String(classLetter).toUpperCase();

    const filtered = database.tasks.filter(t =>
        (t.grade === gradeStr || t.grade === 'all') &&
        (t.classLetter.toUpperCase() === classUpper || t.classLetter === 'all')
    );
    res.json(filtered);
});

// ---------------- Announcement Routes ----------------
app.post('/api/announcement', (req, res) => {
    const { grade, classLetter, message, teacher } = req.body;
    if (!message || !grade || !classLetter || !teacher || !teacher.id) {
        return res.json({ error: 'Missing announcement details or teacher info' });
    }

    const database = readDB();
    const newAnnouncement = {
        id: Date.now().toString(),
        grade: String(grade),
        classLetter: String(classLetter),
        message,
        teacher: { id: teacher.id, name: teacher.name },
        createdAt: new Date().toISOString()
    };

    database.announcements.push(newAnnouncement);
    writeDB(database);
    res.json({ message: 'Announcement added!' });
});

app.get('/api/announcements', (req, res) => {
    const database = readDB();
    res.json(database.announcements);
});

app.get('/api/announcements/student', (req, res) => {
    const { grade, classLetter } = req.query;
    const database = readDB();
    const gradeStr = String(grade);
    const classUpper = String(classLetter).toUpperCase();

    const filtered = database.announcements.filter(a =>
        (a.grade === gradeStr || a.grade === 'all') &&
        (a.classLetter.toUpperCase() === classUpper || a.classLetter === 'all')
    );
    res.json(filtered);
});

app.delete('/api/announcement/:id', (req, res) => {
    const database = readDB();
    const index = database.announcements.findIndex(a => a.id === req.params.id);
    if (index === -1) return res.json({ error: 'Announcement not found' });

    database.announcements.splice(index, 1);
    writeDB(database);
    res.json({ message: 'Announcement deleted!' });
});

// ---------------- File Upload ----------------
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

app.post('/api/upload', upload.single('file'), (req, res) => {
    const { teacherId, grade, classLetter } = req.body;
    if (!req.file || !teacherId) return res.json({ error: 'File and teacherId required' });

    const database = readDB();
    if (!database.uploads) database.uploads = [];
    database.uploads.push({
        id: Date.now().toString(),
        teacherId: String(teacherId),
        filename: req.file.filename,
        originalName: req.file.originalname,
        grade: String(grade || 'all'),
        classLetter: String(classLetter || 'all'),
        uploadedAt: new Date().toISOString()
    });
    writeDB(database);

    res.json({ message: 'File uploaded successfully!' });
});

// Get uploads for teacher/admin
app.get('/api/uploads', (req, res) => {
    const database = readDB();
    const { teacherId } = req.query;
    const files = database.uploads.filter(f => !teacherId || f.teacherId === teacherId);
    res.json({ files });
});

// Get uploads for student
app.get('/api/uploads/student', (req, res) => {
    const { grade, classLetter } = req.query;
    const database = readDB();
    const gradeStr = String(grade);
    const classUpper = String(classLetter).toUpperCase();
    const files = (database.uploads || []).filter(f =>
        (f.grade === gradeStr || f.grade === 'all') &&
        (f.classLetter.toUpperCase() === classUpper || f.classLetter === 'all')
    );
    res.json({ files });
});

// Delete upload
app.delete('/api/upload/:id', (req, res) => {
    const database = readDB();
    const index = database.uploads.findIndex(u => u.id === req.params.id);
    if (index === -1) return res.json({ error: 'File not found' });

    const [file] = database.uploads.splice(index, 1);
    writeDB(database);

    const filePath = path.join(UPLOAD_DIR, file.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    res.json({ message: 'File deleted successfully!' });
});

// Serve uploaded files (static)
app.use('/uploads', express.static(UPLOAD_DIR));

// ---------------- Start Server ----------------
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
