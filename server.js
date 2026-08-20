const express = require("express");
const path = require("path");
const Database = require("better-sqlite3");

const app = express();
const PORT = 3000;

const db = new Database("hostelhub.db");

db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL,
    password TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hostels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    location TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hostel_id INTEGER NOT NULL,
    room_number TEXT NOT NULL,
    capacity INTEGER NOT NULL,
    occupied INTEGER DEFAULT 0,
    FOREIGN KEY (hostel_id)
        REFERENCES hostels(id)
);

CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    hostel_id INTEGER NOT NULL,
    room_id INTEGER NOT NULL,
    booking_date TEXT DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'Pending',
    FOREIGN KEY (student_id)
        REFERENCES students(id),
    FOREIGN KEY (hostel_id)
        REFERENCES hostels(id),
    FOREIGN KEY (room_id)
        REFERENCES rooms(id)
);
`);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));


/* ADD SAMPLE HOSTELS */

const hostelCount = db
    .prepare("SELECT COUNT(*) AS count FROM hostels")
    .get()
    .count;

if (hostelCount === 0) {

    const insertHostel = db.prepare(`
        INSERT INTO hostels
        (name, location, description, price)
        VALUES (?, ?, ?, ?)
    `);

    const insertRoom = db.prepare(`
        INSERT INTO rooms
        (hostel_id, room_number, capacity, occupied)
        VALUES (?, ?, ?, ?)
    `);

    const hostel1 = insertHostel.run(
        "Unity Hall Hostel",
        "Legon, Accra",
        "Comfortable student accommodation close to campus.",
        2500
    ).lastInsertRowid;

    const hostel2 = insertHostel.run(
        "Royal Student Lodge",
        "Madina, Accra",
        "Affordable accommodation for students.",
        2200
    ).lastInsertRowid;

    const hostel3 = insertHostel.run(
        "Campus View Residence",
        "North Legon, Accra",
        "Modern student rooms in a peaceful environment.",
        3000
    ).lastInsertRowid;

    insertRoom.run(hostel1, "A101", 4, 2);
    insertRoom.run(hostel1, "A102", 4, 1);
    insertRoom.run(hostel1, "A103", 2, 0);

    insertRoom.run(hostel2, "B201", 4, 0);
    insertRoom.run(hostel2, "B202", 4, 3);
    insertRoom.run(hostel2, "B203", 2, 1);

    insertRoom.run(hostel3, "C301", 4, 0);
    insertRoom.run(hostel3, "C302", 2, 0);
    insertRoom.run(hostel3, "C303", 4, 2);

    console.log("Sample hostels and rooms added.");
}


/* HOME PAGE */

app.get("/", (req, res) => {

    res.sendFile(
        path.join(__dirname, "public", "index.html")
    );

});


/* GET HOSTELS */

app.get("/api/hostels", (req, res) => {

    const hostels = db.prepare(`
        SELECT *
        FROM hostels
        ORDER BY id DESC
    `).all();

    res.json({
        success: true,
        hostels: hostels
    });

});


/* GET ROOMS FOR A HOSTEL */

app.get("/api/hostels/:id/rooms", (req, res) => {

    const rooms = db.prepare(`
        SELECT *
        FROM rooms
        WHERE hostel_id = ?
    `).all(req.params.id);

    res.json({
        success: true,
        rooms: rooms
    });

});


/* STUDENT REGISTRATION */

app.post("/api/register", (req, res) => {

    const {
        name,
        email,
        phone,
        password
    } = req.body;

    if (!name || !email || !phone || !password) {

        return res.json({
            success: false,
            message: "Please fill all fields."
        });

    }

    try {

        const result = db.prepare(`
            INSERT INTO students
            (name, email, phone, password)
            VALUES (?, ?, ?, ?)
        `).run(
            name,
            email,
            phone,
            password
        );

        res.json({
            success: true,
            message: "Registration successful.",
            studentId: result.lastInsertRowid
        });

    } catch (error) {

        res.json({
            success: false,
            message: "Email already exists."
        });

    }

});


/* STUDENT LOGIN */

app.post("/api/login", (req, res) => {

    const {
        email,
        password
    } = req.body;

    const student = db.prepare(`
        SELECT id, name, email, phone
        FROM students
        WHERE email = ?
        AND password = ?
    `).get(email, password);

    if (!student) {

        return res.json({
            success: false,
            message: "Invalid email or password."
        });

    }

    res.json({
        success: true,
        student: student
    });

});


/* CREATE BOOKING */

app.post("/api/bookings", (req, res) => {

    const {
        studentId,
        hostelId,
        roomId
    } = req.body;

    if (!studentId || !hostelId || !roomId) {

        return res.json({
            success: false,
            message: "Please select a hostel and room."
        });

    }

    const booking = db.prepare(`
        INSERT INTO bookings
        (student_id, hostel_id, room_id)
        VALUES (?, ?, ?)
    `).run(
        studentId,
        hostelId,
        roomId
    );

    res.json({
        success: true,
        message: "Booking submitted successfully.",
        bookingId: booking.lastInsertRowid
    });

});


/* STUDENT - VIEW BOOKING */

app.get("/api/student/bookings/:studentId", (req, res) => {

    const booking = db.prepare(`
        SELECT
            bookings.id,
            students.name AS student_name,
            hostels.name AS hostel_name,
            rooms.room_number,
            bookings.booking_date,
            bookings.status

        FROM bookings

        JOIN students
            ON bookings.student_id = students.id

        JOIN hostels
            ON bookings.hostel_id = hostels.id

        JOIN rooms
            ON bookings.room_id = rooms.id

        WHERE bookings.student_id = ?

        ORDER BY bookings.id DESC

        LIMIT 1
    `).get(req.params.studentId);

    res.json({
        success: true,
        booking: booking || null
    });

});


/* MANAGER - VIEW BOOKINGS */

app.get("/api/manager/bookings", (req, res) => {

    const bookings = db.prepare(`
        SELECT
            bookings.id,
            students.name AS student_name,
            students.email,
            students.phone,
            hostels.name AS hostel_name,
            rooms.room_number,
            bookings.booking_date,
            bookings.status

        FROM bookings

        JOIN students
            ON bookings.student_id = students.id

        JOIN hostels
            ON bookings.hostel_id = hostels.id

        JOIN rooms
            ON bookings.room_id = rooms.id

        ORDER BY bookings.id DESC
    `).all();

    res.json({
        success: true,
        bookings: bookings
    });

});


/* MANAGER - APPROVE OR REJECT */

app.patch("/api/manager/bookings/:id", (req, res) => {

    try {

        const { status } = req.body;
        const bookingId = req.params.id;


        /* CHECK VALID STATUS */

        if (
            status !== "Approved" &&
            status !== "Rejected"
        ) {

            return res.json({
                success: false,
                message: "Invalid status."
            });

        }


        /* CHECK IF BOOKING EXISTS */

        const booking = db.prepare(`
            SELECT id
            FROM bookings
            WHERE id = ?
        `).get(bookingId);


        if (!booking) {

            return res.json({
                success: false,
                message: "Booking not found."
            });

        }


        /* UPDATE BOOKING STATUS */

        db.prepare(`
            UPDATE bookings
            SET status = ?
            WHERE id = ?
        `).run(
            status,
            bookingId
        );


        /* SUCCESS RESPONSE */

        res.json({

            success: true,

            message:
                `Booking ${status.toLowerCase()} successfully.`

        });

    }

    catch (error) {

        console.error(
            "Booking update error:",
            error
        );

        res.status(500).json({

            success: false,

            message:
                "Booking could not be updated."

        });

    }

});


/* START SERVER */

app.listen(PORT, '0.0.0.0', () => {
    console.log(
        `HostelHub running at http://localhost:${PORT}`
    );

});