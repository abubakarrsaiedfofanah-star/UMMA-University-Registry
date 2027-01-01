import { BookOpen, GraduationCap, HeartHandshake } from "lucide-react";

export const universityPrinciples = [
  { title: "Our vision", text: "Academic excellence and innovation, guided by Islamic values, to help transform society." },
  { title: "Our mission", text: "Quality university education through excellent teaching, learning, scholarship, research and community outreach." },
  { title: "Our values", text: "Innovation and creativity, nurturing excellence, shared knowledge and collaboration, responsibility, inclusion and empowerment." },
];

export const universityServices = [
  { title: "Programmes and admissions", text: "Explore Umma University programmes and application information.", href: "https://umma.ac.ke/programme-portfolio/", action: "View programmes", icon: GraduationCap, photo: `${import.meta.env.BASE_URL}media/umma-campus-courtyard.jpg`, photoAlt: "Umma University campus courtyard" },
  { title: "Library and research support", text: "Access library borrowing, digital learning resources and research assistance.", href: "https://library.umma.ac.ke/services/", action: "Explore library services", icon: BookOpen, photo: `${import.meta.env.BASE_URL}media/umma-library-reading.jpg`, photoAlt: "Students reading in the Umma University Library" },
  { title: "Student financial aid", text: "Learn about scholarships, bursaries and interest-free study loans through UU-SSP.", href: "https://umma.ac.ke/financial-aid/", action: "View financial aid", icon: HeartHandshake, photo: `${import.meta.env.BASE_URL}media/umma-student-life.webp`, photoAlt: "Umma University students meeting on campus" },
];

export const universityContacts = [
  { label: "Email", value: "info@umma.ac.ke", href: "mailto:info@umma.ac.ke", action: "Send an email" },
  { label: "Telephone", value: "+254 746 790 207", href: "tel:+254746790207", action: "Call the University" },
  { label: "WhatsApp", value: "+254 703 969 000", href: "https://wa.me/254703969000", action: "Message on WhatsApp" },
];

export const universityAddress = { label: "Kajiado Campus", street: "Namanga Road, Kajiado County", postal: "Box 713-01100, Kajiado, Kenya", map: "https://www.google.com/maps/search/?api=1&query=Umma+University+Kajiado+Campus" };
