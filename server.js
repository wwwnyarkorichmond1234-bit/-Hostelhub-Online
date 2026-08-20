const express = require("express");
const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");

const app = express();

// Render provides PORT automatically.
// When running on your laptop, it will use 3000.
const PORT = process.env.PORT || 3000;


// --------------------------------------------------
// DATABASE
// --------------------------------------------------

const dbPath = path.join(__dirname, "hostelhub.db");
const db = new Database(dbPath);

db.pragma("foreign_keys = ON");


// --------------------------------------------------
// FIND PUBLIC FOLDER
// Works with both "public" and "Public"
// --------------------------------------------------

let publicDir;

if (fs.existsSync(path.join(__dirname, "public"))) {
    publicDir = path.join(__dirname, "public");
} else if (fs.existsSync(path.join(__dirname, "Public"))) {
    publicDir = path.join(__dirname, "Public");
} else {
    publicDir = path.join(__dirname, "public");
}

console.log("Public folder:", publicDir);


// --------------------------------------------------
// DATABASE TABLES
// --------------------------------------------------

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
            ON DELETE CASCADE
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


// --------------------------------------------------
// MIDDLEWARE
// --------------------------------------------------

app.use(express.json());

app.use(
    express.urlencoded({
        extended: true
    })
);

app.use(express.static(publicDir));


// --------------------------------------------------
// ADD SAMPLE HOSTELS
// Only adds them if database is empty.
// --------------------------------------------------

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


    // HOSTEL 1

    const hostel1 = insertHostel.run(
        "Unity Hall Hostel",
        "Legon, Accra",
        "Comfortable student accommodation close to campus.",
        2500
    ).lastInsertRowid;


    // HOSTEL 2

    const hostel2 = insertHostel.run(
        "Royal Student Lodge",
        "Madina, Accra",
        "Affordable accommodation for students.",
        2200
    ).lastInsertRowid;


    // HOSTEL 3

    const hostel3 = insertHostel.run(
        "Campus View Residence",
        "North Legon, Accra",
        "Modern student rooms in a peaceful environment.",
        3000
    ).lastInsertRowid;


    // ROOMS FOR HOSTEL 1

    insertRoom.run(
        hostel1,
        "A101",
        4,
        2
    );

    insertRoom.run(
        hostel1,
        "A102",
        4,
        1
    );

    insertRoom.run(
        hostel1,
        "A103",
        2,
        0
    );


    // ROOMS FOR HOSTEL 2

    insertRoom.run(
        hostel2,
        "B201",
        4,
        0
    );

    insertRoom.run(
        hostel2,
        "B202",
        4,
        3
    );

    insertRoom.run(
        hostel2,
        "B203",
        2,
        1
    );


    // ROOMS FOR HOSTEL 3

    insertRoom.run(
        hostel3,
        "C301",
        4,
        0
    );

    insertRoom.run(
        hostel3,
        "C302",
        2,
        0
    );

    insertRoom.run(
        hostel3,
        "C303",
        4,
        2
    );


    console.log("Sample hostels and rooms added.");
}


// --------------------------------------------------
// HOME PAGE
// --------------------------------------------------

app.get("/", (req, res) => {

    const indexFile = path.join(
        publicDir,
        "index.html"
    );

    const capitalIndexFile = path.join(
        publicDir,
        "Index.html"
    );


    if (fs.existsSync(indexFile)) {

        return res.sendFile(indexFile);

    }


    if (fs.existsSync(capitalIndexFile)) {

        return res.sendFile(capitalIndexFile);

    }


    return res.status(404).send(
        "HostelHub homepage not found."
    );

});


// --------------------------------------------------
// GET ALL HOSTELS
// --------------------------------------------------

app.get("/api/hostels", (req, res) => {

    try {

        const hostels = db
            .prepare(`
                SELECT *
                FROM hostels
                ORDER BY id DESC
            `)
            .all();


        res.json({
            success: true,
            hostels: hostels
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Could not load hostels."
        });

    }

});


// --------------------------------------------------
// GET ROOMS FOR A HOSTEL
// --------------------------------------------------

app.get("/api/hostels/:id/rooms", (req, res) => {

    try {

        const hostelId = Number(req.params.id);


        if (!Number.isInteger(hostelId)) {

            return res.status(400).json({
                success: false,
                message: "Invalid hostel ID."
            });

        }


        const rooms = db
            .prepare(`
                SELECT
                    id,
                    hostel_id,
                    room_number,
                    capacity,
                    occupied,
                    (capacity - occupied) AS available
                FROM rooms
                WHERE hostel_id = ?
                ORDER BY room_number
            `)
            .all(hostelId);


        res.json({
            success: true,
            rooms: rooms
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Could not load rooms."
        });

    }

});


// --------------------------------------------------
// STUDENT REGISTRATION
// --------------------------------------------------

app.post("/api/register", (req, res) => {

    try {

        const {
            name,
            email,
            phone,
            password
        } = req.body;


        if (
            !name ||
            !email ||
            !phone ||
            !password
        ) {

            return res.status(400).json({
                success: false,
                message: "Please fill all fields."
            });

        }


        const cleanName = String(name).trim();
        const cleanEmail = String(email).trim().toLowerCase();
        const cleanPhone = String(phone).trim();


        if (cleanEmail.length < 5) {

            return res.status(400).json({
                success: false,
                message: "Please enter a valid email."
            });

        }


        if (password.length < 4) {

            return res.status(400).json({
                success: false,
                message:
                    "Password must be at least 4 characters."
            });

        }


        const existingStudent = db
            .prepare(`
                SELECT id
                FROM students
                WHERE email = ?
            `)
            .get(cleanEmail);


        if (existingStudent) {

            return res.status(409).json({
                success: false,
                message: "Email already exists."
            });

        }


        const result = db
            .prepare(`
                INSERT INTO students
                (name, email, phone, password)
                VALUES (?, ?, ?, ?)
            `)
            .run(
                cleanName,
                cleanEmail,
                cleanPhone,
                password
            );


        res.json({

            success: true,

            message:
                "Registration successful.",

            studentId:
                result.lastInsertRowid

        });

    } catch (error) {

        console.error(
            "Registration error:",
            error
        );


        res.status(500).json({

            success: false,

            message:
                "Registration failed."

        });

    }

});


// --------------------------------------------------
// STUDENT LOGIN
// --------------------------------------------------

app.post("/api/login", (req, res) => {

    try {

        const {
            email,
            password
        } = req.body;


        if (!email || !password) {

            return res.status(400).json({

                success: false,

                message:
                    "Please enter email and password."

            });

        }


        const student = db
            .prepare(`
                SELECT
                    id,
                    name,
                    email,
                    phone
                FROM students
                WHERE email = ?
                AND password = ?
            `)
            .get(
                String(email).trim().toLowerCase(),
                password
            );


        if (!student) {

            return res.status(401).json({

                success: false,

                message:
                    "Invalid email or password."

            });

        }


        res.json({

            success: true,

            message:
                "Login successful.",

            student: student

        });

    } catch (error) {

        console.error(
            "Login error:",
            error
        );


        res.status(500).json({

            success: false,

            message:
                "Login failed."

        });

    }

});


// --------------------------------------------------
// CREATE BOOKING
// --------------------------------------------------

app.post("/api/bookings", (req, res) => {

    try {

        const {
            studentId,
            hostelId,
            roomId
        } = req.body;


        if (
            !studentId ||
            !hostelId ||
            !roomId
        ) {

            return res.status(400).json({

                success: false,

                message:
                    "Please select a hostel and room."

            });

        }


        // Check student

        const student = db
            .prepare(`
                SELECT id
                FROM students
                WHERE id = ?
            `)
            .get(studentId);


        if (!student) {

            return res.status(404).json({

                success: false,

                message:
                    "Student not found."

            });

        }


        // Check room

        const room = db
            .prepare(`
                SELECT
                    id,
                    hostel_id,
                    capacity,
                    occupied
                FROM rooms
                WHERE id = ?
            `)
            .get(roomId);


        if (!room) {

            return res.status(404).json({

                success: false,

                message:
                    "Room not found."

            });

        }


        // Make sure room belongs to selected hostel

        if (
            Number(room.hostel_id) !==
            Number(hostelId)
        ) {

            return res.status(400).json({

                success: false,

                message:
                    "Selected room does not belong to this hostel."

            });

        }


        // Check availability

        if (room.occupied >= room.capacity) {

            return res.status(400).json({

                success: false,

                message:
                    "This room is already full."

            });

        }


        // Check if student already has pending/approved booking

        const existingBooking = db
            .prepare(`
                SELECT id
                FROM bookings
                WHERE student_id = ?
                AND status IN ('Pending', 'Approved')
                LIMIT 1
            `)
            .get(studentId);


        if (existingBooking) {

            return res.status(400).json({

                success: false,

                message:
                    "You already have an active booking."

            });

        }


        const booking = db
            .prepare(`
                INSERT INTO bookings
                (student_id, hostel_id, room_id)
                VALUES (?, ?, ?)
            `)
            .run(
                studentId,
                hostelId,
                roomId
            );


        res.json({

            success: true,

            message:
                "Booking submitted successfully.",

            bookingId:
                booking.lastInsertRowid

        });

    } catch (error) {

        console.error(
            "Booking error:",
            error
        );


        res.status(500).json({

            success: false,

            message:
                "Booking could not be submitted."

        });

    }

});


// --------------------------------------------------
// STUDENT VIEW BOOKING
// --------------------------------------------------

app.get(
    "/api/student/bookings/:studentId",
    (req, res) => {

        try {

            const booking = db
                .prepare(`
                    SELECT
                        bookings.id,
                        students.name AS student_name,
                        students.email,
                        students.phone,
                        hostels.name AS hostel_name,
                        hostels.location,
                        rooms.room_number,
                        rooms.capacity,
                        bookings.booking_date,
                        bookings.status

                    FROM bookings

                    JOIN students
                        ON bookings.student_id =
                           students.id

                    JOIN hostels
                        ON bookings.hostel_id =
                           hostels.id

                    JOIN rooms
                        ON bookings.room_id =
                           rooms.id

                    WHERE bookings.student_id = ?

                    ORDER BY bookings.id DESC

                    LIMIT 1
                `)
                .get(req.params.studentId);


            res.json({

                success: true,

                booking:
                    booking || null

            });

        } catch (error) {

            console.error(error);

            res.status(500).json({

                success: false,

                message:
                    "Could not load booking."

            });

        }

    }
);


// --------------------------------------------------
// MANAGER VIEW ALL BOOKINGS
// --------------------------------------------------

app.get(
    "/api/manager/bookings",
    (req, res) => {

        try {

            const bookings = db
                .prepare(`
                    SELECT
                        bookings.id,
                        students.name AS student_name,
                        students.email,
                        students.phone,
                        hostels.name AS hostel_name,
                        hostels.location,
                        rooms.room_number,
                        bookings.booking_date,
                        bookings.status

                    FROM bookings

                    JOIN students
                        ON bookings.student_id =
                           students.id

                    JOIN hostels
                        ON bookings.hostel_id =
                           hostels.id

                    JOIN rooms
                        ON bookings.room_id =
                           rooms.id

                    ORDER BY bookings.id DESC
                `)
                .all();


            res.json({

                success: true,

                bookings:
                    bookings

            });

        } catch (error) {

            console.error(error);

            res.status(500).json({

                success: false,

                message:
                    "Could not load bookings."

            });

        }

    }
);


// --------------------------------------------------
// MANAGER APPROVE / REJECT BOOKING
// --------------------------------------------------

app.patch(
    "/api/manager/bookings/:id",
    (req, res) => {

        try {

            const {
                status
            } = req.body;


            const bookingId =
                Number(req.params.id);


            // Validate status

            if (
                status !== "Approved" &&
                status !== "Rejected"
            ) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Invalid status."

                });

            }


            // Find booking

            const booking = db
                .prepare(`
                    SELECT
                        id,
                        hostel_id,
                        room_id,
                        status
                    FROM bookings
                    WHERE id = ?
                `)
                .get(bookingId);


            if (!booking) {

                return res.status(404).json({

                    success: false,

                    message:
                        "Booking not found."

                });

            }


            // If already has requested status

            if (
                booking.status === status
            ) {

                return res.json({

                    success: true,

                    message:
                        `Booking is already ${status.toLowerCase()}.`

                });

            }


            // APPROVE BOOKING

            if (status === "Approved") {

                const room = db
                    .prepare(`
                        SELECT
                            capacity,
                            occupied
                        FROM rooms
                        WHERE id = ?
                    `)
                    .get(booking.room_id);


                if (!room) {

                    return res.status(404).json({

                        success: false,

                        message:
                            "Room not found."

                    });

                }


                if (
                    room.occupied >=
                    room.capacity
                ) {

                    return res.status(400).json({

                        success: false,

                        message:
                            "Cannot approve. Room is full."

                    });

                }


                const approveBooking =
                    db.transaction(() => {

                        db.prepare(`
                            UPDATE bookings
                            SET status = 'Approved'
                            WHERE id = ?
                        `).run(bookingId);


                        db.prepare(`
                            UPDATE rooms
                            SET occupied = occupied + 1
                            WHERE id = ?
                        `).run(booking.room_id);

                    });


                approveBooking();

            }


            // REJECT BOOKING

            else {

                db.prepare(`
                    UPDATE bookings
                    SET status = 'Rejected'
                    WHERE id = ?
                `).run(bookingId);

            }


            res.json({

                success: true,

                message:
                    `Booking ${status.toLowerCase()} successfully.`

            });

        } catch (error) {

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

    }
);


// --------------------------------------------------
// 404 API HANDLER
// --------------------------------------------------

app.use("/api", (req, res) => {

    res.status(404).json({

        success: false,

        message:
            "API endpoint not found."

    });

});


// --------------------------------------------------
// ERROR HANDLER
// --------------------------------------------------

app.use((error, req, res, next) => {

    console.error(
        "Server error:",
        error
    );


    res.status(500).json({

        success: false,

        message:
            "Something went wrong on the server."

    });

});


// --------------------------------------------------
// START SERVER
// --------------------------------------------------

app.listen(
    PORT,
    "0.0.0.0",
    () => {

        console.log(
            `HostelHub running on port ${PORT}`
        );

        console.log(
            `Public files served from: ${publicDir}`
        );

    }
);